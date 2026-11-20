import { getAdapter } from "../adapter/registry.ts";
import type { OrderModification, PositionModification } from "../adapter/types.ts";
import { uid } from "../lib/uid.ts";
import type { DrawingLine } from "../pages/trading/constants.ts";
import type { AccountMetricsResponse } from "./api/auth.ts";
import type {
  CreateJournalEntryInput,
  JournalEntriesResponse,
  JournalEntry,
  UpdateJournalEntryInput,
} from "./api/journal.ts";
import type { MarketDataCandlesPayload } from "./api/market-data.ts";
import * as replay from "./replay.ts";
import type { Account, Candle, Order, PlaceOrderInput, Position, Symbol } from "./schemas.ts";

/**
 * Internal data facade.
 *
 * Everything in the terminal reads and writes through this object, and every
 * method here resolves against whatever adapter is installed (see
 * `src/adapter/`). Applications never implement this shape — they implement
 * the much smaller `OpenChartsAdapter` contract, and this layer maps it onto
 * the calls the UI has always made.
 *
 * Keeping the mapping in one place means the public contract can stay small and
 * stable while the internals are free to change.
 */

export const API_BASE = "";

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 0, code = "API_ERROR") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/** Trading is optional in the contract; tell the caller plainly when it is absent. */
function trading() {
  const gateway = getAdapter().trading;
  if (!gateway) {
    throw new ApiError(
      "This OpenCharts adapter provides market data only — trading is not available.",
      501,
      "TRADING_UNSUPPORTED",
    );
  }
  return gateway;
}

// ── Storage-backed user data ──────────────────────────────
// Drawings, chart templates and journal entries go through the adapter's
// storage driver so an integrator can keep them with the user's account.

async function readJSON<T>(key: string, fallback: T): Promise<T> {
  const storage = getAdapter().storage;
  if (!storage) return fallback;
  const raw = await storage.get(key);
  if (raw == null) return fallback;
  try { return JSON.parse(raw) as T; }
  catch { throw new Error(`Stored data for ${key} is unreadable. Existing data was not overwritten.`); }
}

async function writeJSON(key: string, value: unknown): Promise<void> {
  const storage = getAdapter().storage;
  if (!storage) throw new Error("Storage is unavailable. Changes were not saved.");
  await storage.set(key, JSON.stringify(value));
}

const DRAW_KEY = (symbol: string) => `oc_drawings_${symbol}`;
const JOURNAL_KEY = "oc_journal_entries";

// Serialize each read-modify-write within this tab. A failed write must not
// poison later queued work. Other tabs/devices require the adapter's own locking.
const drawingQueues = new Map<string, Promise<void>>();
function drawingWrite<T>(symbol: string, operation: () => Promise<T>): Promise<T> {
  const previous = drawingQueues.get(symbol) ?? Promise.resolve();
  const result = previous.then(operation);
  const settled = result.then(() => undefined, () => undefined);
  drawingQueues.set(symbol, settled);
  void settled.then(() => { if (drawingQueues.get(symbol) === settled) drawingQueues.delete(symbol); });
  return result;
}

async function readDrawings(symbol: string): Promise<DrawingLine[]> {
    const list = await readJSON<unknown>(DRAW_KEY(symbol), []);
    if (!Array.isArray(list)) throw new Error("Stored drawings are invalid. Existing data was not overwritten.");
    return list as DrawingLine[];
}
// Journal writes are ordered within this tab; failed operations do not block later work.
let journalQueue: Promise<void> = Promise.resolve();
function journalWrite<T>(operation: () => Promise<T>): Promise<T> {
  const result = journalQueue.then(operation);
  journalQueue = result.then(() => undefined, () => undefined);
  return result;
}
async function readJournal(): Promise<JournalEntry[]> {
  const value = await readJSON<unknown>(JOURNAL_KEY, []);
  if (!Array.isArray(value)) throw new Error("Stored journal is invalid. Existing data was not overwritten.");
  return value as JournalEntry[];
}

const chartDrawings = {
  // A symbol re-open waits for earlier local writes before reading its state.
  list: async (symbol: string): Promise<DrawingLine[]> => {
    await drawingQueues.get(symbol);
    return readDrawings(symbol);
  },
  save: async (symbol: string, _timeframe: string, drawing: DrawingLine) =>
    drawingWrite(symbol, async () => {
      const list = (await readDrawings(symbol)).filter((d) => d.id !== drawing.id);
      list.push(drawing);
      await writeJSON(DRAW_KEY(symbol), list);
      return { saved: true };
    }),
  remove: async (drawingId: string, knownSymbol?: string) => {
    const symbols = knownSymbol ? [{ name: knownSymbol }] : await api.getSymbols();
    for (const symbol of symbols) {
      await drawingWrite(symbol.name, async () => {
        const list = await readDrawings(symbol.name);
        if (list.some((d) => d.id === drawingId)) {
          await writeJSON(DRAW_KEY(symbol.name), list.filter((d) => d.id !== drawingId));
        }
      });
    }
    return { deleted: true };
  },
  clear: async (symbol: string) => drawingWrite(symbol, async () => {
    await readDrawings(symbol); // Do not overwrite unreadable data.
    await writeJSON(DRAW_KEY(symbol), []);
    return { cleared: true };
  }),
};

// ── Derived responses ─────────────────────────────────────

function metricsFrom(account: Account): AccountMetricsResponse {
  return {
    accountId: account.id,
    equity: account.equity,
    balance: account.balance,
    freeMargin: account.freeMargin,
    marginUsed: account.margin,
    floatingPnl: account.equity - account.balance,
    dailyPnl: 0,
    ddDaily: null,
    ddDailyMax: null,
    ddTotal: null,
    ddTotalMax: null,
    ddTrailing: null,
    ddTrailingMax: null,
    trailingDrawdownFloor: null,
    trailingDrawdownPeak: null,
    trailingDrawdownMode: null,
    trailingDrawdownTrailMode: null,
    trailingDrawdownFloorLocked: false,
    trailingDrawdownTrailToBreakeven: false,
    profitTargetPercent: null,
    profitTargetProgress: 0,
    minTradingDays: null,
    tradingDaysCompleted: 0,
    minDaysProgress: 0,
    status: account.status,
    phase: account.phase,
    highWaterMark: account.balance,
    startingBalance: account.template?.startingBalance ?? account.balance,
    currency: "USD",
    lastMarkTs: new Date().toISOString(),
  } as AccountMetricsResponse;
}

const candlesPayload = (candles: Candle[]): MarketDataCandlesPayload => ({
  candles: candles.map((c) => ({ ...c, timestamp: c.time * 1000 })),
  metadata: { isPartial: false, backfillQueued: false, historicalCoverageStart: null },
});

const DEMO_USER = {
  id: "demo-user",
  email: "demo@opencharts.dev",
  firstName: "Demo",
  lastName: "Trader",
  roles: ["trader"],
  status: "ACTIVE",
  createdAt: new Date().toISOString(),
};

type AuthResponse = { accessToken: string; refreshToken: string; user: typeof DEMO_USER };
const authResponse = (): AuthResponse => ({
  accessToken: "local",
  refreshToken: "local",
  user: DEMO_USER,
});

export const api = {
  // ── Session ──
  // OpenCharts ships no authentication: the host application owns identity and
  // decides what its adapter exposes. These keep the existing store happy.
  login: (_email: string, _password: string): Promise<AuthResponse> =>
    Promise.resolve(authResponse()),
  demoLogin: (): Promise<AuthResponse> => Promise.resolve(authResponse()),
  completeMfaLogin: (_token: string, _code: string): Promise<AuthResponse> =>
    Promise.resolve(authResponse()),
  logout: (_refreshToken?: string) => Promise.resolve({ success: true }),
  refreshToken: (_token: string) =>
    Promise.resolve({ accessToken: "local", refreshToken: "local" }),

  // ── Market data ──
  getSymbols: async (): Promise<Symbol[]> => getAdapter().marketData.getSymbols(),

  getCandles: async (
    symbol: string,
    timeframe: string,
    limit?: number,
    range?: { fromMs?: number; toMs?: number },
  ): Promise<Candle[]> =>
    getAdapter().marketData.getCandles({
      symbol,
      timeframe,
      limit,
      fromMs: range?.fromMs,
      toMs: range?.toMs,
    }),

  getCandlesWithMeta: async (
    symbol: string,
    timeframe: string,
    limit?: number,
    range?: { fromMs?: number; toMs?: number },
  ): Promise<MarketDataCandlesPayload> =>
    api.getCandles(symbol, timeframe, limit, range).then(candlesPayload),

  getTick: async (symbol: string) => {
    const quote = await getAdapter().marketData.getQuote?.(symbol);
    return quote ?? { symbol, bid: 0, ask: 0, timestamp: Date.now() };
  },

  getMarketDataHealth: () => Promise.resolve({ status: "ok" as const }),

  /** No calendar provider in the contract; hosts render their own if they have one. */
  getEconomicCalendar: (_currencies: string[], _from?: string, _to?: string) =>
    Promise.resolve([]),

  // ── Accounts ──
  // These are `async` so a missing gateway (or a throwing one) rejects rather
  // than throwing synchronously past the caller's .catch().
  getMyAccounts: async (): Promise<Account[]> => trading().getAccounts(),
  getAccountMetrics: async (accountId: string): Promise<AccountMetricsResponse> => {
    const accounts = await trading().getAccounts();
    const account = accounts.find((a) => a.id === accountId) ?? accounts[0];
    if (!account) throw new ApiError("No trading account available", 404, "NO_ACCOUNT");
    return metricsFrom(account);
  },

  // ── Trading ──
  getPositions: async (accountId: string): Promise<Position[]> =>
    trading().getPositions(accountId),
  getOrders: async (accountId: string, status?: string): Promise<Order[]> =>
    trading().getOrders(accountId, status),
  getClosedPositions: async (accountId: string, page = 1) =>
    trading().getClosedPositions(accountId, page),

  placeOrder: async (input: PlaceOrderInput): Promise<Order> => trading().placeOrder(input),
  modifyOrder: async (orderId: string, modification: OrderModification): Promise<Order> =>
    trading().modifyOrder(orderId, modification),
  cancelOrder: async (orderId: string) => {
    await trading().cancelOrder(orderId);
    return { success: true };
  },
  cancelAllOrders: async (accountId?: string) => {
    await trading().cancelAllOrders(accountId);
    return { success: true };
  },
  closePosition: async (positionId: string, quantity?: number) => {
    await trading().closePosition(positionId, quantity);
    return { success: true };
  },
  closeAllPositions: async (accountId?: string) => {
    await trading().closeAllPositions(accountId);
    return { success: true };
  },
  modifyPosition: async (
    positionId: string,
    modification: PositionModification,
  ): Promise<Position> => trading().modifyPosition(positionId, modification),

  // ── Chart persistence ──
  chartDrawings,
  getPreferences: (): Promise<Record<string, string> | null> => Promise.resolve(null),
  savePreferences: (_prefs: Record<string, string>) => Promise.resolve({ success: true }),

  // ── Trade journal ──
  getJournalEntries: async (
    accountId: string,
    opts?: { limit?: number; symbol?: string },
  ): Promise<JournalEntriesResponse> => {
    await journalQueue;
    const all = await readJournal();
    let entries = all.filter((e) => e.accountId === accountId);
    if (opts?.symbol) entries = entries.filter((e) => e.symbolName === opts.symbol);
    const total = entries.length;
    if (opts?.limit != null && opts.limit > 0) entries = entries.slice(0, opts.limit);
    return { entries, total };
  },
  createJournalEntry: async (data: CreateJournalEntryInput): Promise<JournalEntry> => journalWrite(async () => {
    const entry: JournalEntry = {
      id: uid(),
      accountId: data.accountId,
      positionId: data.positionId ?? null,
      symbolName: data.symbolName ?? null,
      side: data.side ?? null,
      entryPrice: data.entryPrice ?? null,
      exitPrice: data.exitPrice ?? null,
      pnl: data.pnl ?? null,
      emotion: data.emotion ?? null,
      setupType: null,
      rating: data.rating ?? null,
      tags: data.tags ?? [],
      notes: data.notes ?? "",
      createdAt: new Date().toISOString(),
    };
    const all = await readJournal();
    await writeJSON(JOURNAL_KEY, [entry, ...all]);
    return entry;
  }),
  updateJournalEntry: async (
    id: string,
    data: UpdateJournalEntryInput,
  ): Promise<JournalEntry | null> => journalWrite(async () => {
    const list = [...await readJournal()];
    const idx = list.findIndex((e) => e.id === id);
    if (idx < 0) return null;
    const updated: JournalEntry = {
      ...list[idx]!,
      ...(data.emotion !== undefined ? { emotion: data.emotion } : {}),
      ...(data.rating !== undefined ? { rating: data.rating } : {}),
      ...(data.tags !== undefined ? { tags: data.tags } : {}),
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
    };
    list[idx] = updated;
    await writeJSON(JOURNAL_KEY, list);
    return updated;
  }),
  deleteJournalEntry: async (id: string) => journalWrite(async () => {
    const list = await readJournal();
    await writeJSON(
      JOURNAL_KEY,
      list.filter((e) => e.id !== id),
    );
    return { success: true };
  }),

  // ── Session replay ──
  // Built on top of `marketData.getCandles`, so replay works against any
  // adapter rather than needing one of its own.
  replayGetSession: (_accountId: string, sessionDate: string, symbol?: string) =>
    replay.getSession(sessionDate, symbol),
  replayStart: (_accountId: string, sessionDate: string, speed = 1, symbol?: string) =>
    replay.start(sessionDate, speed, symbol),
  replayPause: (_accountId: string, _sessionDate: string) => {
    replay.pause();
    return Promise.resolve({ success: true });
  },
  replayResume: (_accountId: string, _sessionDate: string) => {
    replay.resume();
    return Promise.resolve({ success: true });
  },
  replayStop: (_accountId: string, _sessionDate: string) => {
    replay.stop();
    return Promise.resolve({ success: true });
  },
  replaySetSpeed: (_accountId: string, _sessionDate: string, speed: number) =>
    Promise.resolve(replay.setSpeed(speed)),
  replaySeek: (_accountId: string, _sessionDate: string, timestamp: string) =>
    Promise.resolve(replay.seek(timestamp)),
  replayPatchSession: (
    _accountId: string,
    patch: { sessionDate?: string; cursorTimestamp?: number },
  ) => {
    replay.patchSession(patch);
    return Promise.resolve({ success: true });
  },
};
