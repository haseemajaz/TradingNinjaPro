import { useEffect, useState } from "react";
import { rsi, type CandleData } from "./lib/indicators.ts";
import type { OpenChartsAdapter } from "./adapter/types.ts";
import type { LocalSession } from "./ninja-session.ts";
import type { IndicatorAlert } from "./ninja-workspace.ts";

const browserIsOnline = () => navigator.onLine !== false;
const PERIOD_SECONDS = { "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400 } as const;
export function indicatorReadingIsStale(bar: number, timeframe: IndicatorAlert["timeframe"], now: number): boolean {
  return now - (bar + PERIOD_SECONDS[timeframe]) * 1000 >= PERIOD_SECONDS[timeframe] * 1000;
}
export type IndicatorStatus = { checkedAt: number; checkedAlerts: string[]; value?: number; bar?: number; error?: string; pending?: boolean; waiting?: string };
// Include creation time and every condition field to distinguish restored/edited alerts sharing an ID.
export const indicatorAlertIdentity = (a: IndicatorAlert) => JSON.stringify([a.id, a.asset, a.timeframe, a.direction, a.threshold, a.createdAt]);
export const indicatorStatusForAlert = (statuses: IndicatorStatuses, a: IndicatorAlert) => {
  const status = statuses[indicatorKey(a.asset, a.timeframe)];
  return status?.checkedAlerts.includes(indicatorAlertIdentity(a)) ? status : undefined;
};
export type IndicatorStatuses = Record<string, IndicatorStatus>;
export const indicatorKey = (asset: string, timeframe: IndicatorAlert["timeframe"]) => `${asset}:${timeframe}`;

/** RSI is calculated from up to 100 completed bars. Never fire on stale or malformed history. */
export function completedRsi(data: CandleData[], timeframe: IndicatorAlert["timeframe"], now: number): { value: number; bar: number } {
  if (!Array.isArray(data) || data.length > 1000 || !Number.isFinite(now)) throw new Error("Invalid candle history.");
  const seconds = PERIOD_SECONDS[timeframe];
  for (let i = 0; i < data.length; i++) {
    const c = data[i]!;
    if (!c || !Number.isInteger(c.time) || c.time <= 0 || c.time * 1000 > now || ![c.open, c.high, c.low, c.close].every(Number.isFinite) || c.open <= 0 || c.low <= 0 || c.close <= 0 || c.high > 1e12 || c.high < Math.max(c.open, c.close) || c.low > Math.min(c.open, c.close) || (c.volume != null && (!Number.isFinite(c.volume) || c.volume < 0)) || (i > 0 && c.time - data[i - 1]!.time !== seconds)) throw new Error("Invalid, gapped or unordered candle history.");
  }
  const bars = data.filter((c) => (c.time + seconds) * 1000 <= now).slice(-100);
  if (bars.length < 30) throw new Error("Not enough completed candles.");
  const last = bars.at(-1)!;
  if (indicatorReadingIsStale(last.time, timeframe, now)) throw new Error("Completed candle history is stale.");
  const value = rsi(bars, 14).at(-1)?.value;
  if (value == null || !Number.isFinite(value) || value < 0 || value > 100) throw new Error("RSI unavailable.");
  return { value, bar: last.time };
}

export function fireIndicatorAlerts(alerts: IndicatorAlert[], eligibleIds: Set<string>, asset: string, timeframe: IndicatorAlert["timeframe"], reading: { value: number; bar: number }, now: number): IndicatorAlert[] {
  let changed = false;
  const next = alerts.map((alert) => {
    if (alert.firedAt || !eligibleIds.has(alert.id) || alert.asset !== asset || alert.timeframe !== timeframe || !(alert.direction === "above" ? reading.value >= alert.threshold : reading.value <= alert.threshold)) return alert;
    changed = true; return { ...alert, firedAt: new Date(now).toISOString(), firedValue: reading.value, firedBar: reading.bar };
  });
  return changed ? next : alerts;
}

// Gate raw provider requests across effect restarts within this adapter instance.
// It deliberately cannot coordinate another tab, reload, adapter or other feature.
const requestGates = new WeakMap<OpenChartsAdapter, { pending: Set<string>; lastRequested: Map<string, number>; lastAny: number | null }>();
const REQUEST_WAIT_MS = 15_000;
const MAX_OUTSTANDING = 2;

/** One foreground check at a time; timed-out raw requests remain bounded. */
export function useIndicatorAlerts(session: LocalSession, adapter: OpenChartsAdapter): IndicatorStatuses {
  const [stored, setStored] = useState<{ session: LocalSession; adapter: OpenChartsAdapter; statuses: IndicatorStatuses }>({ session, adapter, statuses: {} });
  useEffect(() => {
    let stopped = false; let timer: ReturnType<typeof setTimeout> | undefined;
    let waitTimer: ReturnType<typeof setTimeout> | undefined;
    const gate = requestGates.get(adapter) ?? { pending: new Set<string>(), lastRequested: new Map<string, number>(), lastAny: null };
    requestGates.set(adapter, gate);
    const setStatus = (key: string, status: IndicatorStatus) => setStored((prev) => ({
      session, adapter, statuses: { ...(prev.session === session && prev.adapter === adapter ? prev.statuses : {}), [key]: status },
    }));
    const run = async () => {
      if (stopped) return;
      const state = session.getState();
      if (!document.hidden && browserIsOnline() && state.status !== "busy" && state.status !== "blocked") {
        const now = Date.now();
        const groups = new Map<string, IndicatorAlert[]>();
        for (const alert of state.workspace.indicatorAlerts) {
          if (alert.firedAt) continue;
          const key = indicatorKey(alert.asset, alert.timeframe);
          groups.set(key, [...(groups.get(key) ?? []), alert]);
        }
        for (const [key, alerts] of groups) {
          if (gate.pending.has(key)) setStatus(key, { checkedAt: now, checkedAlerts: alerts.map(indicatorAlertIdentity), waiting: "A previous request for this pair and timeframe is still pending; no duplicate request will be sent." });
        }
        const due = [...groups.entries()].filter(([key]) => !gate.pending.has(key) && (gate.lastRequested.get(key) == null || now - gate.lastRequested.get(key)! >= 60_000)).sort((a, b) => (gate.lastRequested.get(a[0]) ?? 0) - (gate.lastRequested.get(b[0]) ?? 0));
        if (gate.pending.size >= MAX_OUTSTANDING) {
          for (const [key, alerts] of due) setStatus(key, { checkedAt: now, checkedAlerts: alerts.map(indicatorAlertIdentity), waiting: "Waiting for an available request slot; earlier provider requests have not settled." });
        } else if (due[0] && (gate.lastAny == null || now - gate.lastAny >= 5_000)) {
          const [key, alerts] = due[0]; const { asset, timeframe } = alerts[0]!;
          gate.lastRequested.set(key, now); gate.lastAny = now; gate.pending.add(key);
          const checkedAlerts = alerts.map(indicatorAlertIdentity);
          setStatus(key, { checkedAt: now, checkedAlerts, pending: true });
          // Convert synchronous provider throws to rejected promises as well.
          let raw: Promise<CandleData[]>;
          try { raw = Promise.resolve(adapter.marketData.getCandles({ symbol: asset, timeframe, limit: 100 })); }
          catch (error) { raw = Promise.reject(error); }
          void raw.then(() => { gate.pending.delete(key); }, () => { gate.pending.delete(key); });
          try {
            const data = await Promise.race([raw, new Promise<never>((_, reject) => {
              waitTimer = setTimeout(() => reject(new Error("Check timed out after 15 seconds; the provider request may still be pending.")), REQUEST_WAIT_MS);
            })]);
            const at = Date.now(); const reading = completedRsi(data, timeframe, at);
            if (!stopped) {
              const latest = session.getState();
              if (!document.hidden && browserIsOnline() && latest.status !== "busy" && latest.status !== "blocked") {
                const captured = new Set(checkedAlerts);
                const eligible = new Set(latest.workspace.indicatorAlerts.filter((a) => captured.has(indicatorAlertIdentity(a))).map((a) => a.id));
                const next = fireIndicatorAlerts(latest.workspace.indicatorAlerts, eligible, asset, timeframe, reading, at);
                if (next !== latest.workspace.indicatorAlerts) session.updateWorkspace({ ...latest.workspace, indicatorAlerts: next });
                setStatus(key, { checkedAt: at, checkedAlerts, ...reading });
              } else setStatus(key, { checkedAt: at, checkedAlerts, error: "Check discarded while monitoring was unavailable." });
            }
          } catch (error) {
            if (!stopped) setStatus(key, { checkedAt: Date.now(), checkedAlerts, error: error instanceof Error ? error.message : "History unavailable." });
          } finally { clearTimeout(waitTimer); waitTimer = undefined; }
        }
      }
      if (!stopped) timer = setTimeout(() => { void run(); }, 5000);
    };
    void run();
    return () => { stopped = true; clearTimeout(timer); clearTimeout(waitTimer); };
  }, [session, adapter]);
  return stored.session === session && stored.adapter === adapter ? stored.statuses : {};
}
