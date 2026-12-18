import { afterEach, describe, expect, it } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import { useInstrumentLabels } from "./useInstrumentLabels.ts";
import { useTradingStore } from "../services/store.tsx";
import type { Account } from "../services/schemas.ts";

afterEach(() => cleanup());

const seedAccount = (instrumentType: "FOREX" | "FUTURES" | "CRYPTO" | "EQUITIES") => {
  const account = { id: "demo", template: { instrumentType } } as unknown as Account;
  useTradingStore.setState({ accounts: [account], activeAccountId: "demo" });
};

describe("instrument labels", () => {
  it("labels futures quantities as contracts, formatted as integers", () => {
    seedAccount("FUTURES");
    const { result } = renderHook(() => useInstrumentLabels());
    expect(result.current.instrumentType).toBe("FUTURES");
    expect(result.current.isFutures).toBe(true);
    expect(result.current.unitLabel).toBe("contracts");
    expect(result.current.unitLabelCap).toBe("Contracts");
    expect(result.current.formatQty(2.5)).toBe("3 contracts");
  });

  it("labels equities quantities as shares, formatted as integers", () => {
    seedAccount("EQUITIES");
    const { result } = renderHook(() => useInstrumentLabels());
    expect(result.current.instrumentType).toBe("EQUITIES");
    expect(result.current.isFutures).toBe(false);
    expect(result.current.unitLabel).toBe("shares");
    expect(result.current.unitLabelCap).toBe("Shares");
    expect(result.current.formatQty(2.5)).toBe("3 shares");
  });

  it("labels forex quantities as lots, formatted to two decimals", () => {
    seedAccount("FOREX");
    const { result } = renderHook(() => useInstrumentLabels());
    expect(result.current.instrumentType).toBe("FOREX");
    expect(result.current.isFutures).toBe(false);
    expect(result.current.unitLabel).toBe("lots");
    expect(result.current.unitLabelCap).toBe("Lots");
    expect(result.current.formatQty(2.5)).toBe("2.50 lots");
  });

  it("falls back to forex labels when no account is active", () => {
    useTradingStore.setState({ accounts: [], activeAccountId: "demo" });
    const { result } = renderHook(() => useInstrumentLabels());
    expect(result.current.instrumentType).toBe("FOREX");
    expect(result.current.unitLabel).toBe("lots");
    expect(result.current.formatQty(1)).toBe("1.00 lots");
  });
});
