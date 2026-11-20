import { useEffect, useRef } from "react";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { TrendingUp, TrendingDown } from "lucide-react";
import { useInstrumentLabels } from "../../hooks/useInstrumentLabels.ts";

interface OrderConfirmDialogProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  order: {
    symbol: string;
    side: "BUY" | "SELL";
    type: string;
    quantity: number;
    price?: number;
    stopPrice?: number;
    takeProfit?: number;
    stopLoss?: number;
  } | null;
  tick?: { bid: number; ask: number; timestamp?: number };
  paperExecution?: boolean;
  formatSymbol?: (symbol: string) => string;
  symbolInfo?: {
    digits?: number;
    pip?: number;
    contractSize?: number;
    marginPercent?: number;
    commission?: number;
    [key: string]: unknown;
  } | null;
  loading?: boolean;
}

export function OrderConfirmDialog({
  isOpen,
  onConfirm,
  onCancel,
  order,
  tick,
  symbolInfo,
  loading,
  paperExecution = false,
  formatSymbol,
}: OrderConfirmDialogProps) {
  const { formatQty } = useInstrumentLabels();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelRef.current?.focus();
    return () => {
      if (previous?.isConnected && previous !== document.body) previous.focus();
      else document.querySelector<HTMLElement>('[aria-label="Open trading panel"]')?.focus();
    };
  }, [isOpen]);
  if (!isOpen || !order) return null;

  const executionPrice =
    order.type === "MARKET"
      ? paperExecution && tick
        ? (tick.bid + tick.ask) / 2
        : order.side === "BUY" ? tick?.ask : tick?.bid
      : order.price || order.stopPrice;

  const marginRequired =
    executionPrice && symbolInfo
      ? order.quantity *
        (symbolInfo.contractSize || 100000) *
        executionPrice *
        ((symbolInfo.marginPercent || 1) / 100)
      : null;

  const commission = symbolInfo ? (symbolInfo.commission || 0) * order.quantity : null;

  const tpPnl =
    order.takeProfit && executionPrice
      ? (order.side === "BUY"
          ? order.takeProfit - executionPrice
          : executionPrice - order.takeProfit) *
        order.quantity *
        (symbolInfo?.contractSize || 100000)
      : null;

  const slPnl =
    order.stopLoss && executionPrice
      ? (order.side === "BUY" ? order.stopLoss - executionPrice : executionPrice - order.stopLoss) *
        order.quantity *
        (symbolInfo?.contractSize || 100000)
      : null;

  return (
    <>
      <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm" onClick={() => { if (!loading) onCancel(); }} />
      <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget && !loading) onCancel(); }}>
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="order-confirm-title"
          onKeyDown={(e) => {
            if (e.key === "Escape" && !loading) { e.preventDefault(); e.stopPropagation(); onCancel(); return; }
            if (e.key !== "Tab") return;
            const controls = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])') ?? []);
            if (!controls.length) { e.preventDefault(); return; }
            const first = controls[0]!; const last = controls[controls.length - 1]!;
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
          }}
          className="w-full max-w-sm max-h-[calc(100vh-2rem)] overflow-y-auto bg-card border border-border rounded-xl shadow-2xl">
          <div
            className={cn(
              "px-5 py-3 border-b",
              order.side === "BUY" ? "bg-buy/10 border-buy/20" : "bg-sell/10 border-sell/20",
            )}
          >
            <h3 id="order-confirm-title" className="text-sm font-semibold flex items-center gap-2">
              {order.side === "BUY" ? (
                <TrendingUp className="h-4 w-4 text-buy" />
              ) : (
                <TrendingDown className="h-4 w-4 text-sell" />
              )}
              Confirm {order.side} Order
            </h3>
          </div>

          <div className="px-5 py-4 space-y-2 text-sm">
            <Row label="Symbol" value={formatSymbol?.(order.symbol) ?? order.symbol} bold />
            <Row
              label="Side"
              value={order.side}
              valueClass={order.side === "BUY" ? "text-buy" : "text-sell"}
            />
            <Row label="Type" value={order.type} />
            <Row label="Volume" value={formatQty(order.quantity)} />
            {executionPrice && <Row label={order.type === "MARKET" ? (paperExecution ? "Indicative midpoint" : "Indicative quote") : "Trigger price"} value={formatNumber(executionPrice, 5)} />}
            {paperExecution && <p className="text-xs text-muted-foreground">{order.type === "MARKET" ? "Paper fill uses the latest midpoint when submitted; it can change." : "Trigger price is not a guaranteed fill price."}{tick?.timestamp ? ` Quote received ${new Date(tick.timestamp).toLocaleTimeString()}.` : " No quote available."}</p>}
            {order.takeProfit && (
              <Row
                label="Take Profit"
                value={formatNumber(order.takeProfit, 5)}
                extra={
                  tpPnl !== null ? `(${tpPnl >= 0 ? "+" : ""}${formatCurrency(tpPnl)})` : undefined
                }
                valueClass="text-buy"
              />
            )}
            {order.stopLoss && (
              <Row
                label="Stop Loss"
                value={formatNumber(order.stopLoss, 5)}
                extra={
                  slPnl !== null ? `(${slPnl >= 0 ? "+" : ""}${formatCurrency(slPnl)})` : undefined
                }
                valueClass="text-sell"
              />
            )}
            {marginRequired !== null && (
              <Row label="Margin Required" value={formatCurrency(marginRequired)} />
            )}
            {commission !== null && <Row label="Commission" value={formatCurrency(commission)} />}
          </div>

          <div className="px-5 py-3 border-t border-border/40 flex gap-2">
            <Button ref={cancelRef} variant="outline" className="flex-1" onClick={onCancel} disabled={loading}>
              Cancel
            </Button>
            <Button
              variant={order.side === "BUY" ? "buy" : "sell"}
              className="flex-1"
              onClick={onConfirm}
              loading={loading}
              disabled={loading}
            >
              {loading ? "Placing..." : `Confirm ${order.side}`}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}

function Row({
  label,
  value,
  valueClass,
  bold,
  extra,
}: {
  label: string;
  value: string;
  valueClass?: string;
  bold?: boolean;
  extra?: string;
}) {
  return (
    <div className="flex items-center justify-between py-0.5">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className={cn("font-mono text-xs", valueClass, bold && "font-semibold text-sm")}>
        {value}
        {extra && <span className="text-[10px] ml-1 opacity-70">{extra}</span>}
      </span>
    </div>
  );
}
