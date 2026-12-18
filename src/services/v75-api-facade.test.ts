import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDemoAdapter } from "../adapter/demo.ts";
import { setAdapter } from "../adapter/registry.ts";
import type { OpenChartsAdapter } from "../adapter/types.ts";
import { api, ApiError } from "./api.ts";
import type { Account } from "./schemas.ts";
import type { DrawingLine } from "../pages/trading/constants.ts";

const DRAW_KEY = (symbol: string) => `oc_drawings_${symbol}`;
const JOURNAL_KEY = "oc_journal_entries";

const drawing = (id: string): DrawingLine =>
  ({ id, type: "trendline", price: 100, color: "#2962ff" }) as DrawingLine;

// Market data only: no storage driver, no trading gateway.
const marketOnly = () => ({ marketData: {} }) as unknown as OpenChartsAdapter;

const account = (id: string, template?: Record<string, unknown>): Account =>
  ({
    id,
    equity: 10000,
    balance: 10000,
    freeMargin: 10000,
    margin: 0,
    status: "ACTIVE",
    phase: "CHALLENGE",
    template,
  }) as unknown as Account;

beforeEach(() => {
  setAdapter(createDemoAdapter());
  window.localStorage.removeItem(DRAW_KEY("BTCUSD"));
  window.localStorage.removeItem(DRAW_KEY("ETHUSD"));
  window.localStorage.removeItem(JOURNAL_KEY);
});

afterEach(() => {
  window.localStorage.removeItem(DRAW_KEY("BTCUSD"));
  window.localStorage.removeItem(DRAW_KEY("ETHUSD"));
  window.localStorage.removeItem(JOURNAL_KEY);
});

describe("data facade without a storage driver", () => {
  it("falls back to empty data on reads and refuses writes", async () => {
    const restore = setAdapter(marketOnly());
    try {
      expect(await api.chartDrawings.list("BTCUSD")).toEqual([]);
      expect(await api.getJournalEntries("demo")).toEqual({ entries: [], total: 0 });
      await expect(api.chartDrawings.save("BTCUSD", "1h", drawing("d1"))).rejects.toThrow(
        "Storage is unavailable. Changes were not saved.",
      );
      await expect(
        api.createJournalEntry({ accountId: "demo", symbolName: "BTCUSD" }),
      ).rejects.toThrow("Storage is unavailable. Changes were not saved.");
    } finally {
      restore();
    }
  });

  it("returns a zero quote when the adapter exposes no getQuote", async () => {
    const restore = setAdapter(marketOnly());
    try {
      const tick = await api.getTick("BTCUSD");
      expect(tick.symbol).toBe("BTCUSD");
      expect(tick.bid).toBe(0);
      expect(tick.ask).toBe(0);
    } finally {
      restore();
    }
  });
});

describe("chart drawings through the facade", () => {
  it("rejects corrupt stored drawings instead of overwriting them", async () => {
    window.localStorage.setItem(DRAW_KEY("BTCUSD"), '{"not":"array"}');
    await expect(api.chartDrawings.list("BTCUSD")).rejects.toThrow(
      "Stored drawings are invalid. Existing data was not overwritten.",
    );
    // The corrupt value is left untouched.
    expect(window.localStorage.getItem(DRAW_KEY("BTCUSD"))).toBe('{"not":"array"}');
  });

  it("removes a drawing across every reported symbol when no symbol is given", async () => {
    await api.chartDrawings.save("BTCUSD", "1h", drawing("d1"));
    expect(await api.chartDrawings.list("BTCUSD")).toHaveLength(1);
    expect(await api.chartDrawings.remove("d1")).toEqual({ deleted: true });
    expect(await api.chartDrawings.list("BTCUSD")).toEqual([]);
  });

  it("leaves a symbol's drawings untouched when the id is not among them", async () => {
    await api.chartDrawings.save("BTCUSD", "1h", drawing("d1"));
    expect(await api.chartDrawings.remove("other-id", "BTCUSD")).toEqual({ deleted: true });
    expect(await api.chartDrawings.list("BTCUSD")).toHaveLength(1);
  });
});

describe("account metrics through the facade", () => {
  const tradingAdapter = (accounts: Account[], seenPages: number[] = []) =>
    ({
      marketData: {},
      trading: {
        getAccounts: async () => accounts,
        getClosedPositions: async (_accountId: string, page?: number) => {
          seenPages.push(page ?? -1);
          return { data: [], total: 0, page: page ?? 1, pageSize: 50, totalPages: 0 };
        },
      },
    }) as unknown as OpenChartsAdapter;

  it("uses a template starting balance, falls back to the balance, and to the first account", async () => {
    const withTemplate = account("a", { startingBalance: 5000 });
    const withoutTemplate = account("b");
    const restore = setAdapter(tradingAdapter([withTemplate, withoutTemplate]));
    try {
      expect((await api.getAccountMetrics("a")).startingBalance).toBe(5000);
      expect((await api.getAccountMetrics("b")).startingBalance).toBe(10000);
      // An unknown id resolves to the first account, not a throw.
      expect((await api.getAccountMetrics("missing")).accountId).toBe("a");
    } finally {
      restore();
    }
  });

  it("rejects when no trading account exists at all", async () => {
    const restore = setAdapter(tradingAdapter([]));
    try {
      await expect(api.getAccountMetrics("a")).rejects.toMatchObject({
        message: "No trading account available",
      });
      await expect(api.getAccountMetrics("a")).rejects.toBeInstanceOf(ApiError);
    } finally {
      restore();
    }
  });

  it("defaults the closed-positions page to 1", async () => {
    const seenPages: number[] = [];
    const restore = setAdapter(tradingAdapter([account("a")], seenPages));
    try {
      await api.getClosedPositions("a");
      expect(seenPages).toEqual([1]);
      await api.getClosedPositions("a", 3);
      expect(seenPages).toEqual([1, 3]);
    } finally {
      restore();
    }
  });
});

describe("journal entries through the facade", () => {
  it("updates only the fields given, leaving the rest untouched", async () => {
    const created = await api.createJournalEntry({
      accountId: "acct-v75",
      symbolName: "BTCUSD",
      pnl: 5,
      notes: "kept",
    });
    const byEmotion = await api.updateJournalEntry(created.id, { emotion: "calm" });
    expect(byEmotion?.emotion).toBe("calm");
    expect(byEmotion?.notes).toBe("kept");
    expect(byEmotion?.tags).toEqual([]);
    const byTags = await api.updateJournalEntry(created.id, { tags: ["breakout"] });
    expect(byTags?.tags).toEqual(["breakout"]);
    expect(byTags?.emotion).toBe("calm");
  });

  it("returns null when updating an entry that does not exist", async () => {
    expect(await api.updateJournalEntry("no-such-id", { emotion: "calm" })).toBeNull();
  });
});
