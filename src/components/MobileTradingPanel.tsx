/**
 * ─── Mobile Trading Panel ────────────────────────────────────────
 * Touch-optimized quick-order entry panel for mobile devices.
 * Provides large tap targets, swipeable panels, and quick preset
 * lot sizes for one-tap order placement.
 */
import { useState, useRef, useCallback } from "react";
import { cn } from "@/lib/utils";
import { useInstrumentLabels } from "../hooks/useInstrumentLabels.ts";

interface MobilePosition {
  id: string;
  symbol?: string;
  symbolName?: string;
  side?: "LONG" | "SHORT" | "BUY" | "SELL";
  pnl?: number;
  unrealizedPnl?: number;
  quantity?: number;
  entryPrice?: number;
  currentPrice?: number | null;
  stopLoss?: number | null;
  takeProfit?: number | null;
  [key: string]: unknown;
}

interface MobileTradingPanelProps {
  symbol: string;
  displaySymbol?: string;
  formatSymbol?: (symbol: string) => string;
  positionBlockedReason?: (symbol: string) => string | undefined;
  onModifyPosition?: (id: string) => void;
  onOpenPriceAlerts?: () => void;
  orderBlockedReason?: string;
  executionNote?: string;
  bid?: number;
  ask?: number;
  spread?: number;
  accountBalance?: number;
  oneClick?: boolean;
  onToggleOneClick?: () => void;
  onPlaceOrder: (order: {
    side: "BUY" | "SELL";
    quantity: number;
    type: "MARKET" | "LIMIT" | "STOP";
    price?: number;
    stopPrice?: number;
    stopLoss?: number;
    takeProfit?: number;
    symbol: string;
    accountId?: string;
  }) => void;
  positions: MobilePosition[];
  onClosePosition?: (positionId: string) => void;
  onCloseAllPositions?: () => void;
  /** ID of the position currently being closed — disables that row's Close button */
  closingPositionId?: string | null;
  /** True while close-all is in flight — disables the Close All button */
  closingAll?: boolean;
}

type Tab = "order" | "positions" | "alerts";

const LOT_PRESETS = [0.01, 0.05, 0.1, 0.25, 0.5, 1.0];
const TABS: Tab[] = ["order", "positions", "alerts"];

export function MobileTradingPanel({
  symbol,
  displaySymbol,
  formatSymbol,
  positionBlockedReason,
  onModifyPosition,
  onOpenPriceAlerts,
  orderBlockedReason,
  executionNote,
  bid = 0,
  ask = 0,
  spread: spreadProp,
  accountBalance = 0,
  oneClick = false,
  onToggleOneClick,
  onPlaceOrder,
  positions,
  onClosePosition,
  onCloseAllPositions,
  closingPositionId = null,
  closingAll = false,
}: MobileTradingPanelProps) {
  const { formatQty } = useInstrumentLabels();
  const spread = spreadProp ?? ask - bid;
  const [activeTab, setActiveTab] = useState<Tab>("order");
  const [orderType, setOrderType] = useState<"MARKET" | "LIMIT" | "STOP">("MARKET");
  const [quantity, setQuantity] = useState(0.1);
  const [limitPrice, setLimitPrice] = useState<string>("");
  const [stopLoss, setStopLoss] = useState<string>("");
  const [takeProfit, setTakeProfit] = useState<string>("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Swipe tracking
  const touchStartX = useRef(0);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]!.clientX;
  }, []);

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      const dx = e.changedTouches[0]!.clientX - touchStartX.current;
      if (Math.abs(dx) > 60) {
        const currentIdx = TABS.indexOf(activeTab);
        if (dx > 0 && currentIdx > 0) {
          setActiveTab(TABS[currentIdx - 1]!);
        } else if (dx < 0 && currentIdx < TABS.length - 1) {
          setActiveTab(TABS[currentIdx + 1]!);
        }
      }
    },
    [activeTab],
  );

  const handleOrder = (side: "BUY" | "SELL") => {
    if (orderBlockedReason) return;
    onPlaceOrder({
      side,
      quantity,
      type: orderType,
      symbol,
      price: orderType === "LIMIT" && limitPrice ? Number(limitPrice) : undefined,
      stopPrice: orderType === "STOP" && limitPrice ? Number(limitPrice) : undefined,
      stopLoss: stopLoss ? Number(stopLoss) : undefined,
      takeProfit: takeProfit ? Number(takeProfit) : undefined,
    });
  };

  const totalPnl = positions.reduce((sum: number, p) => sum + (p.pnl ?? p.unrealizedPnl ?? 0), 0);
  const openPositionCount = positions.filter((p) => (p.symbol ?? p.symbolName) === symbol).length;

  return (
    <div
      className="md:hidden flex flex-col bg-background border-t border-border safe-area-bottom"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Tab bar */}
      <div className="flex border-b border-border">
        {[
          { key: "order" as const, label: "Order" },
          { key: "positions" as const, label: `Positions (${positions.length})` },
          { key: "alerts" as const, label: "Alerts" },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            aria-pressed={activeTab === tab.key}
            className={cn(
              "flex-1 py-3 text-xs font-semibold uppercase tracking-wider transition",
              activeTab === tab.key
                ? "text-accent border-b-2 border-accent"
                : "text-muted-foreground",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ORDER TAB */}
      {activeTab === "order" && (
        <div className="p-3 space-y-3">
          {/* Symbol + Spread */}
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-foreground">{displaySymbol ?? symbol}</span>
            <span className="text-xs text-muted-foreground">
              Spread: <span className="text-warning">{spread.toLocaleString(undefined, { maximumFractionDigits: 8 })} {spreadProp == null ? "price units" : "pts"}</span>
            </span>
          </div>

          {/* Order type selector */}
          <div className="flex gap-1.5">
            {(["MARKET", "LIMIT", "STOP"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setOrderType(t)}
                aria-pressed={orderType === t}
                className={cn(
                  "flex-1 py-2 rounded-lg text-xs font-medium transition",
                  orderType === t ? "bg-accent text-primary-foreground" : "bg-card text-muted-foreground",
                )}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Limit/Stop price input */}
          {orderType !== "MARKET" && (
            <div>
              <label htmlFor="mobile-order-price" className="text-xs text-muted-foreground mb-1 block">
                {orderType === "LIMIT" ? "Limit Price" : "Stop Price"}
              </label>
              <input
                id="mobile-order-price"
                type="number"
                step="any"
                value={limitPrice}
                onChange={(e) => setLimitPrice(e.target.value)}
                placeholder={bid.toFixed(5)}
                className="w-full px-3 py-2.5 bg-card border border-border rounded-lg text-foreground text-sm font-mono text-center focus:ring-2 focus:ring-accent"
              />
            </div>
          )}

          {/* Lot size presets */}
          <div>
            <label htmlFor="mobile-order-quantity" className="text-xs text-muted-foreground mb-1.5 block">
              Lot Size: <span className="text-foreground font-mono">{quantity}</span>
            </label>
            <div className="grid grid-cols-3 min-[400px]:grid-cols-6 gap-1.5">
              {LOT_PRESETS.map((lot) => (
                <button
                  key={lot}
                  onClick={() => setQuantity(lot)}
                  className={cn(
                    "py-2.5 rounded-lg text-xs font-mono font-medium transition active:scale-95",
                    quantity === lot
                      ? "bg-accent text-primary-foreground ring-1 ring-accent"
                      : "bg-card text-foreground",
                  )}
                >
                  {lot}
                </button>
              ))}
            </div>
            {/* Custom input */}
            <input
              id="mobile-order-quantity"
              type="number"
              step="0.01"
              min="0.01"
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value) || 0.01)}
              className="w-full mt-2 px-3 py-2 bg-card border border-border rounded-lg text-foreground text-sm font-mono text-center focus:ring-2 focus:ring-accent"
            />
          </div>

          {/* Advanced (SL/TP) toggle */}
          <button
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full text-xs text-muted-foreground hover:text-foreground py-1 transition"
          >
            {showAdvanced ? "▾ Hide SL/TP" : "▸ Set Stop Loss / Take Profit"}
          </button>

          {showAdvanced && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="mobile-stop-loss" className="text-xs text-sell mb-1 block">Stop Loss</label>
                <input
                  id="mobile-stop-loss"
                  type="number"
                  step="any"
                  value={stopLoss}
                  onChange={(e) => setStopLoss(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-2 py-2 bg-card border border-sell/30 rounded-lg text-foreground text-xs font-mono text-center focus:ring-2 focus:ring-sell"
                />
              </div>
              <div>
                <label htmlFor="mobile-take-profit" className="text-xs text-buy mb-1 block">Take Profit</label>
                <input
                  id="mobile-take-profit"
                  type="number"
                  step="any"
                  value={takeProfit}
                  onChange={(e) => setTakeProfit(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-2 py-2 bg-card border border-buy/30 rounded-lg text-foreground text-xs font-mono text-center focus:ring-2 focus:ring-buy"
                />
              </div>
            </div>
          )}

          {onToggleOneClick && <button type="button" aria-pressed={oneClick} onClick={onToggleOneClick} className="text-xs text-foreground underline underline-offset-2">One-click market orders: {oneClick ? "on" : "off"}</button>}
          {executionNote && <p className="text-sm text-foreground">{executionNote}</p>}
          {orderBlockedReason && <p role="status" className="text-sm text-warning">{orderBlockedReason}</p>}
          {/* BUY / SELL buttons — large touch targets */}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleOrder("SELL")}
              disabled={!!orderBlockedReason}
              className="py-4 rounded-xl bg-sell hover:bg-sell/90 active:scale-[0.98] text-white font-bold transition-all"
            >
              <div className="text-lg">SELL</div>
              <div className="text-xs font-mono opacity-80">{bid.toFixed(5)}</div>
            </button>
            <button
              onClick={() => handleOrder("BUY")}
              disabled={!!orderBlockedReason}
              className="py-4 rounded-xl bg-buy hover:bg-buy/90 active:scale-[0.98] text-white font-bold transition-all"
            >
              <div className="text-lg">BUY</div>
              <div className="text-xs font-mono opacity-80">{ask.toFixed(5)}</div>
            </button>
          </div>

          {/* Account info */}
          <div className="flex justify-between text-xs text-muted-foreground pt-1">
            <span>
              Balance: ${accountBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </span>
            <span>Open: {openPositionCount} pos</span>
          </div>
        </div>
      )}

      {/* POSITIONS TAB */}
      {activeTab === "positions" && (
        <div className="p-3 space-y-2 max-h-[50vh] overflow-y-auto">
          {positions.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">No open positions</div>
          ) : (
            <>
              {/* Total P&L bar */}
              <div className="flex items-center justify-between bg-card/60 rounded-lg p-2.5">
                <span className="text-xs text-muted-foreground">
                  Last marked P&L ({positions.length} positions)
                </span>
                <span
                  className={cn(
                    "font-mono font-bold text-sm",
                    totalPnl >= 0 ? "text-buy" : "text-sell",
                  )}
                >
                  {totalPnl >= 0 ? "+" : ""}${totalPnl.toFixed(2)}
                </span>
              </div>

              {/* Position cards */}
              {positions.map((pos) => {
                const posSymbol = pos.symbol ?? pos.symbolName ?? "";
                const posSide =
                  pos.side === "LONG" ? "BUY" : pos.side === "SHORT" ? "SELL" : pos.side;
                const posPnl = pos.pnl ?? pos.unrealizedPnl ?? 0;
                const blocked = positionBlockedReason?.(posSymbol);
                return (
                  <div
                    key={pos.id}
                    className="bg-card/40 border border-border rounded-xl p-3"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "px-1.5 py-0.5 rounded text-xs font-bold",
                            posSide === "BUY"
                              ? "bg-buy/20 text-buy"
                              : "bg-sell/20 text-sell",
                          )}
                        >
                          {posSide}
                        </span>
                        <span className="text-sm font-medium text-foreground">{formatSymbol?.(posSymbol) ?? posSymbol}</span>
                        <span className="text-xs text-muted-foreground">
                          {formatQty(pos.quantity ?? 0)}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "font-mono text-sm font-bold",
                          posPnl >= 0 ? "text-buy" : "text-sell",
                        )}
                      >
                        {posPnl >= 0 ? "+" : ""}${posPnl.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground font-mono">
                        Entry: {pos.entryPrice?.toFixed(5) ?? "—"}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 mt-2 text-xs text-foreground font-mono">
                      <span>Last mark: {pos.currentPrice?.toFixed(5) ?? "—"}</span>
                      <span>SL: {pos.stopLoss?.toFixed(5) ?? "—"}</span>
                      <span>TP: {pos.takeProfit?.toFixed(5) ?? "—"}</span>
                    </div>
                    {blocked && <p className="text-xs text-warning mt-2" role="status">{blocked} · mark may be stale · close unavailable</p>}
                    <div className="flex gap-2 mt-3">
                      {onModifyPosition && <button onClick={() => onModifyPosition(pos.id)} className="px-3 py-2 rounded-lg text-xs font-medium bg-secondary text-secondary-foreground">Modify / partial close</button>}
                      {onClosePosition && (
                        <button
                          onClick={() => onClosePosition(pos.id)}
                          disabled={!!blocked || closingPositionId !== null || closingAll}
                          className={cn(
                            "px-3 py-1.5 rounded-lg text-xs font-medium transition active:scale-95",
                            closingPositionId === pos.id
                              ? "bg-secondary/50 text-muted-foreground cursor-not-allowed"
                              : "bg-secondary hover:bg-sell/40 active:bg-sell/60 text-secondary-foreground",
                          )}
                        >
                          {closingPositionId === pos.id ? "Closing…" : "Close"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Close all button */}
              {positions.length > 1 && onCloseAllPositions && (
                <button
                  onClick={onCloseAllPositions}
                  disabled={closingAll}
                  className={cn(
                    "w-full py-3 rounded-xl text-sm font-semibold transition active:scale-[0.98]",
                    closingAll
                      ? "bg-secondary/30 text-muted-foreground cursor-not-allowed"
                      : "bg-sell/20 hover:bg-sell/30 active:bg-sell/40 text-sell",
                  )}
                >
                  {closingAll ? "Closing All…" : "Close All Positions"}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* ALERTS TAB */}
      {activeTab === "alerts" && (
        <div className="p-3 space-y-3">
          <div className="text-center py-8">
            <p className="text-foreground text-sm">Crypto price alerts are available on the dashboard.</p>
            <p className="text-xs text-muted-foreground mt-1">Alerts require this app to be open and receiving fresh quotes. No push or background delivery.</p>
            {onOpenPriceAlerts && <button onClick={onOpenPriceAlerts} className="mt-3 px-4 py-2 rounded-lg bg-secondary text-secondary-foreground text-sm">Open price alerts</button>}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Mobile-optimized account summary strip shown at top of trading page.
 */
export function MobileAccountBar({
  balance,
  equity,
  margin,
  pnl,
}: {
  balance: number;
  equity: number;
  margin: number;
  pnl: number;
}) {
  return (
    <div className="md:hidden flex items-center gap-2 px-2 py-1 bg-card/80 border-b border-border overflow-x-auto no-scrollbar">
      <div className="shrink-0">
        <div className="text-[11px] text-muted-foreground uppercase">Bal</div>
        <div className="text-[11px] font-mono font-bold text-foreground">
          ${balance.toLocaleString(undefined, { maximumFractionDigits: 0 })}
        </div>
      </div>
      <div className="w-px h-5 bg-border shrink-0" />
      <div className="shrink-0">
        <div className="text-[11px] text-muted-foreground uppercase">Equity</div>
        <div className="text-[11px] font-mono font-bold text-foreground">
          ${equity.toLocaleString(undefined, { maximumFractionDigits: 0 })}
        </div>
      </div>
      <div className="w-px h-5 bg-border shrink-0" />
      <div className="shrink-0">
        <div className="text-[11px] text-muted-foreground uppercase">Margin</div>
        <div className="text-[11px] font-mono font-bold text-foreground">
          ${margin.toLocaleString(undefined, { maximumFractionDigits: 0 })}
        </div>
      </div>
      <div className="w-px h-5 bg-border shrink-0" />
      <div className="shrink-0">
        <div className="text-[11px] text-muted-foreground uppercase">P&L</div>
        <div
          className={cn(
            "text-[11px] font-mono font-bold",
            pnl >= 0 ? "text-buy" : "text-sell",
          )}
        >
          {pnl >= 0 ? "+" : ""}${pnl.toFixed(2)}
        </div>
      </div>
    </div>
  );
}

/**
 * Touch-friendly symbol selector with larger tap targets.
 */
export function MobileSymbolSelector({
  symbols,
  selected,
  onSelect,
}: {
  symbols: Array<{ symbol: string; bid?: number; ask?: number; change?: number }>;
  selected: string;
  onSelect: (symbol: string) => void;
}) {
  return (
    <div className="md:hidden overflow-x-auto no-scrollbar">
      <div className="flex gap-1.5 px-2 py-2">
        {symbols.map((s) => (
          <button
            key={s.symbol}
            onClick={() => onSelect(s.symbol)}
            className={cn(
              "shrink-0 px-3 py-2 rounded-xl text-xs transition active:scale-95",
              selected === s.symbol
                ? "bg-accent text-primary-foreground ring-1 ring-accent"
                : "bg-card text-foreground border border-border",
            )}
          >
            <div className="font-semibold">{s.symbol}</div>
            <div className="font-mono mt-0.5 text-[11px] opacity-75">
              {s.bid != null ? s.bid.toFixed(s.bid > 10 ? 2 : 5) : "—"}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
