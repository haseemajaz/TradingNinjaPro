import type { QueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { OpenChartsProvider } from "./adapter/provider.tsx";
import type { SymbolFeedStatus } from "./ninja-live.ts";
import type { LocalSession } from "./ninja-session.ts";
import { nativePairLabel } from "./lib/symbol-label.ts";
import * as engine from "./services/demo/engine.ts";
import { useTradingStore } from "./services/store.tsx";
import { Terminal } from "./terminal/Terminal.tsx";

/**
 * The native crypto terminal, split out of `TradingNinjaPro.tsx` in v35 so it
 * can be loaded lazily: the chart engine (Lightweight Charts and every panel)
 * is only downloaded the first time the user opens the Crypto view, instead of
 * on every Dashboard landing. Once loaded, the host keeps it mounted (hidden)
 * so chart state survives view switches, exactly as before.
 */

/** Poll the same connection-scoped guard used by the paper gateway. */
export function NinjaNativeTerminal({ getStatus, adapter, queryClient, onOpenPriceAlerts }: { getStatus?: (symbol: string, now?: number) => SymbolFeedStatus; adapter: ReturnType<LocalSession["wrapAdapter"]>; queryClient: QueryClient; onOpenPriceAlerts: () => void }) {
  const symbol = useTradingStore((s) => s.selectedSymbol);
  const [, setNow] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = setInterval(refresh, 1000);
    window.addEventListener("focus", refresh); document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  const status = getStatus?.(symbol);
  const label = status ? { fresh: "Fresh pair quote", stale: "Pair quote stale", waiting: "Waiting for pair quote", reconnecting: "Stream reconnecting", offline: "Stream offline" }[status] : "";
  const model = engine.getExecutionModel();
  const executionNote = model.version === 2
    ? `Paper fills use midpoint adjusted adversely by ${model.slippageBps} bps modelled slippage per fill, plus ${model.commissionBps} bps commission per fill. Leverage ${model.leverageByAssetClass.CRYPTO ?? 100}×; funding is not charged.`
    : "Paper fills use midpoint, not the displayed bid or ask. The current model uses 100× leverage and zero commission.";
  const blockedReason = status && status !== "fresh" ? `${nativePairLabel(symbol)}: ${label}. New orders are paused until a fresh stream quote arrives. Manual closes also require a fresh quote; stops require ticks.` : undefined;
  return <>
    {status && <div className="tnp-symbol-feed" role="status" aria-label="Selected pair stream status"><div><span className={`tnp-status ${status === "fresh" ? "is-live" : ""}`} aria-hidden="true" /><strong>{nativePairLabel(symbol)}</strong><span className={`tnp-feed-pill ${status === "fresh" ? "is-fresh" : "is-paused"}`}>{label}</span></div><small>{status === "fresh" ? "Received locally within 20 seconds · displayed prices may lag · simulated fills use midpoint" : "Displayed prices may be stale or REST-only. New orders and manual closes paused for this pair · stops require ticks"}</small></div>}
    <div className="tnp-terminal"><OpenChartsProvider adapter={adapter} queryClient={queryClient} fallback={<div className="tnp-loading">Preparing your TradingNinjaPro workspace…</div>}><Terminal paperExecution onOpenPriceAlerts={onOpenPriceAlerts} getSymbolStatus={getStatus} orderBlockedReason={blockedReason} formatSymbol={nativePairLabel} executionNote={executionNote} /></OpenChartsProvider></div>
  </>;
}
