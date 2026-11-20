import { TerminalProvider } from "./context.tsx";
import { TradingPage } from "../pages/TradingPage.tsx";

/**
 * The full terminal: chart, toolbar, order ticket, depth, watchlist, positions
 * and replay in the standard layout.
 *
 * ```tsx
 * <OpenChartsProvider adapter={myAdapter}>
 *   <Terminal />
 * </OpenChartsProvider>
 * ```
 *
 * For a different arrangement, use `<TerminalProvider paperExecution={paperExecution} formatSymbol={formatSymbol} getSymbolStatus={getSymbolStatus}>` with the individual
 * panels instead of this component.
 */
export function Terminal({ orderBlockedReason, formatSymbol, executionNote, paperExecution = false, getSymbolStatus, onOpenPriceAlerts }: { orderBlockedReason?: string; formatSymbol?: (symbol: string) => string; executionNote?: string; paperExecution?: boolean; getSymbolStatus?: (symbol: string) => string; onOpenPriceAlerts?: () => void } = {}) {
  return (
    <TerminalProvider paperExecution={paperExecution} formatSymbol={formatSymbol} getSymbolStatus={getSymbolStatus}>
      <TradingPage paperExecution={paperExecution} orderBlockedReason={orderBlockedReason} formatSymbol={formatSymbol} executionNote={executionNote} getSymbolStatus={getSymbolStatus} onOpenPriceAlerts={onOpenPriceAlerts} />
    </TerminalProvider>
  );
}
