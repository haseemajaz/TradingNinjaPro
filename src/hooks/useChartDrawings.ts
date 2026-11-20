import { useCallback, useEffect, useRef, useState } from "react";
import type { DrawingLine } from "../pages/trading/constants";
import { api } from "../services/api";
import { toast } from "../services/toast";

// One reversible mutation for the undo/redo stacks.
type HistoryOp =
  | { kind: "add"; drawing: DrawingLine }
  | { kind: "update"; before: DrawingLine; after: DrawingLine }
  | { kind: "remove"; drawing: DrawingLine }
  | { kind: "clear"; drawings: DrawingLine[] };

const HISTORY_LIMIT = 100;

// Render order: lower zIndex first (drawn underneath). Stable for ties, so
// drawings without an explicit zIndex keep creation order.
function sortByZ(list: DrawingLine[]): DrawingLine[] {
  return [...list].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
}

const NO_DRAWINGS: DrawingLine[] = [];

export function useChartDrawings(symbol: string, timeframe: string) {
  // State is tagged with the symbol it belongs to. Switching symbols therefore
  // needs no reset: drawings loaded for the previous symbol simply stop
  // matching and render as empty until the new set arrives. (The old code
  // cleared state from an effect, which cost an extra render and briefly
  // showed the wrong symbol's drawings.)
  const [loaded, setLoaded] = useState<{ symbol: string; list: DrawingLine[]; ready: boolean }>({
    symbol,
    list: NO_DRAWINGS,
    ready: false,
  });
  // Discard the previous symbol's ready state synchronously on navigation,
  // including a quick A → B → A switch while B is still loading.
  if (loaded.symbol !== symbol) setLoaded({ symbol, list: NO_DRAWINGS, ready: false });
  const drawingReady = loaded.symbol === symbol && loaded.ready;
  const drawings = drawingReady ? loaded.list : NO_DRAWINGS;
  const readySymbolRef = useRef<string | null>(null);
  const ensureReady = useCallback(() => {
    if (readySymbolRef.current === symbol) return true;
    toast.warning("Drawings unavailable", "Wait for drawings to load, or check browser storage and reload.");
    return false;
  }, [symbol]);
  const [drawingSaveError, setDrawingSaveError] = useState(false);
  const reportStorageError = useCallback(() => {
    setDrawingSaveError(true);
    toast.error("Drawing storage error", "Drawing changes may not be saved. Check browser storage before reapplying them.");
  }, []);
  const setDrawings = useCallback(
    (list: DrawingLine[]) => setLoaded({ symbol, list, ready: true }),
    [symbol],
  );
  // Mirror of `drawings` so mutators can read current state synchronously
  // (needed to capture `before` snapshots for undo without stale closures).
  // Only ever touched from event handlers and async callbacks, never render.
  const drawingsRef = useRef<DrawingLine[]>([]);
  const undoStackRef = useRef<HistoryOp[]>([]);
  const redoStackRef = useRef<HistoryOp[]>([]);

  // Drawings load per symbol and are shared across timeframes (TradingView
  // behavior) — switching TF keeps them in place with no refetch.
  useEffect(() => {
    let cancelled = false;
    readySymbolRef.current = null;
    // Everything is swapped when the new symbol's drawings land, so the effect
    // body itself stays free of state and ref mutation. Until then the tagged
    // state below renders as empty rather than showing the old symbol's work.
    api.chartDrawings
      .list(symbol)
      .then((data) => {
        if (cancelled) return;
        const sorted = sortByZ(data ?? []);
        drawingsRef.current = sorted;
        undoStackRef.current = [];
        redoStackRef.current = [];
        readySymbolRef.current = symbol;
        setLoaded({ symbol, list: sorted, ready: true });
      })
      .catch(() => { if (!cancelled) reportStorageError(); });
    return () => {
      cancelled = true;
    };
  }, [symbol, reportStorageError]);

  // ── Primitive applies (state + ref mirror + server, no history) ──

  const applyAdd = useCallback((d: DrawingLine) => {
    drawingsRef.current = sortByZ([...drawingsRef.current, d]);
    setDrawings(drawingsRef.current);
    api.chartDrawings.save(symbol, timeframe, d).catch(reportStorageError);
  }, [setDrawings, symbol, timeframe, reportStorageError]);

  // The drawings POST endpoint upserts by drawingId, so edits reuse save().
  const applyUpdate = useCallback((d: DrawingLine) => {
    drawingsRef.current = sortByZ(drawingsRef.current.map((x) => (x.id === d.id ? d : x)));
    setDrawings(drawingsRef.current);
    api.chartDrawings.save(symbol, timeframe, d).catch(reportStorageError);
  }, [setDrawings, symbol, timeframe, reportStorageError]);

  const applyRemove = useCallback((id: string) => {
    drawingsRef.current = drawingsRef.current.filter((x) => x.id !== id);
    setDrawings(drawingsRef.current);
    api.chartDrawings.remove(id, symbol).catch(reportStorageError);
  }, [setDrawings, symbol, reportStorageError]);

  const pushHistory = useCallback((op: HistoryOp) => {
    undoStackRef.current.push(op);
    if (undoStackRef.current.length > HISTORY_LIMIT) undoStackRef.current.shift();
    redoStackRef.current = [];
  }, []);

  // ── Public mutators (record history) ──

  const addDrawing = useCallback(
    (d: DrawingLine) => {
      if (!ensureReady()) return;
      pushHistory({ kind: "add", drawing: d });
      applyAdd(d);
    },
    [pushHistory, applyAdd, ensureReady],
  );

  const updateDrawing = useCallback(
    (d: DrawingLine) => {
      if (!ensureReady()) return;
      const before = drawingsRef.current.find((x) => x.id === d.id);
      if (before) pushHistory({ kind: "update", before, after: d });
      applyUpdate(d);
    },
    [pushHistory, applyUpdate, ensureReady],
  );

  const removeDrawing = useCallback(
    (id: string) => {
      if (!ensureReady()) return;
      const drawing = drawingsRef.current.find((x) => x.id === id);
      if (drawing) pushHistory({ kind: "remove", drawing });
      applyRemove(id);
    },
    [pushHistory, applyRemove, ensureReady],
  );

  const clearDrawings = useCallback(() => {
    if (!ensureReady()) return;
    if (drawingsRef.current.length > 0) {
      pushHistory({ kind: "clear", drawings: drawingsRef.current });
    }
    drawingsRef.current = [];
    setDrawings([]);
    api.chartDrawings.clear(symbol).catch(reportStorageError);
  }, [pushHistory, setDrawings, symbol, reportStorageError, ensureReady]);

  // ── Undo / redo ──

  const revertOp = useCallback(
    (op: HistoryOp) => {
      if (op.kind === "add") applyRemove(op.drawing.id);
      else if (op.kind === "update") applyUpdate(op.before);
      else if (op.kind === "remove") applyAdd(op.drawing);
      else for (const d of op.drawings) applyAdd(d);
    },
    [applyAdd, applyUpdate, applyRemove],
  );

  const replayOp = useCallback(
    (op: HistoryOp) => {
      if (op.kind === "add") applyAdd(op.drawing);
      else if (op.kind === "update") applyUpdate(op.after);
      else if (op.kind === "remove") applyRemove(op.drawing.id);
      else for (const d of op.drawings) applyRemove(d.id);
    },
    [applyAdd, applyUpdate, applyRemove],
  );

  const undo = useCallback(() => {
    if (!ensureReady()) return;
    const op = undoStackRef.current.pop();
    if (!op) return;
    revertOp(op);
    redoStackRef.current.push(op);
  }, [revertOp, ensureReady]);

  const redo = useCallback(() => {
    if (!ensureReady()) return;
    const op = redoStackRef.current.pop();
    if (!op) return;
    replayOp(op);
    undoStackRef.current.push(op);
  }, [replayOp, ensureReady]);

  return { drawings, drawingReady, drawingSaveError, addDrawing, updateDrawing, removeDrawing, clearDrawings, undo, redo };
}
