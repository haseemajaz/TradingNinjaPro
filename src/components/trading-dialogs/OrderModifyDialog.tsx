import { useState } from "react";
import { useDialogFocus } from "../../hooks/useDialogFocus.ts";
import { api } from "../../services/api";
import { toast } from "../../services/toast";
import { cn, formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { X, SlidersHorizontal } from "lucide-react";
import { useInstrumentLabels } from "../../hooks/useInstrumentLabels.ts";

interface OrderModifyDialogProps {
  order: {
    id: string;
    symbolName: string;
    side: string;
    type: string;
    quantity: number;
    price?: number | null;
    stopPrice?: number | null;
    takeProfit?: number | null;
    stopLoss?: number | null;
  } | null;
  onClose: () => void;
  onSaved: () => void;
  tick?: { bid: number; ask: number };
}

/**
 * The parent mounts this with `key={order.id}`, so each order gets a fresh
 * instance and the form initialises straight from props. That replaces an
 * effect that copied the order into state on every change — one render cycle
 * shorter, and no window where the fields show the previous order's values.
 */
export function OrderModifyDialog({ order, onClose, onSaved, tick }: OrderModifyDialogProps) {
  const { unitLabelCap, isFutures } = useInstrumentLabels();
  const [price, setPrice] = useState(() =>
    order?.price != null
      ? String(order.price)
      : order?.stopPrice != null
        ? String(order.stopPrice)
        : "",
  );
  const [quantity, setQuantity] = useState(() => (order ? String(order.quantity) : ""));
  const [tp, setTp] = useState(() => (order?.takeProfit != null ? String(order.takeProfit) : ""));
  const [sl, setSl] = useState(() => (order?.stopLoss != null ? String(order.stopLoss) : ""));
  const [saving, setSaving] = useState(false);

  const { ref: dialogRef, onKeyDown: handleDialogKeyDown } = useDialogFocus(!!order);

  if (!order) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      const modifications: {
        price?: number;
        stopPrice?: number;
        quantity?: number;
        takeProfit?: number | null;
        stopLoss?: number | null;
      } = {};
      const newPrice = parseFloat(price);
      const newQty = parseFloat(quantity);
      const newTp = tp ? parseFloat(tp) : null;
      const newSl = sl ? parseFloat(sl) : null;

      if (!Number.isFinite(newPrice) || newPrice <= 0 || !Number.isFinite(newQty) || newQty <= 0 ||
          (tp !== "" && (!Number.isFinite(newTp) || newTp! <= 0)) ||
          (sl !== "" && (!Number.isFinite(newSl) || newSl! <= 0))) {
        throw new Error("Enter positive numbers for price, quantity and any protection levels.");
      }
      if (newPrice !== (order.type === "STOP" ? order.stopPrice : order.price)) {
        if (order.type === "STOP") modifications.stopPrice = newPrice;
        else modifications.price = newPrice;
      }
      if (newQty !== order.quantity) modifications.quantity = newQty;
      if (tp !== "" && newTp !== order.takeProfit) modifications.takeProfit = newTp;
      if (sl !== "" && newSl !== order.stopLoss) modifications.stopLoss = newSl;
      if (tp === "" && order.takeProfit != null) modifications.takeProfit = null;
      if (sl === "" && order.stopLoss != null) modifications.stopLoss = null;

      if (Object.keys(modifications).length === 0) {
        toast.info("No Changes", "No modifications to apply");
        setSaving(false);
        return;
      }

      const updated = await api.modifyOrder(order.id, modifications);
      const changed = ["price", "stopPrice", "quantity", "takeProfit", "stopLoss"].some((key) => {
        const field = key as "price" | "stopPrice" | "quantity" | "takeProfit" | "stopLoss";
        return updated[field] !== order[field];
      });
      if (changed) toast.success("Order Modified", "Pending order has been updated");
      else toast.info("No Changes", "The order remains unchanged after price rounding.");
      onSaved();
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      if (e?.code === "REQUEST_TIMEOUT") {
        toast.error(
          "Request Timed Out",
          "The server didn't respond in time. Check your connection and try again.",
        );
      } else {
        toast.error("Modify Failed", e?.message || "Could not modify order");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" onClick={() => { if (!saving) onClose(); }} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}>
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="order-modify-title" tabIndex={-1} onKeyDown={(e) => handleDialogKeyDown(e, onClose, saving)} className="w-full max-w-sm max-h-[calc(100vh-2rem)] overflow-y-auto bg-card border border-border rounded-xl shadow-2xl">
          <div
            className={cn(
              "px-5 py-3 border-b flex items-center justify-between",
              order.side === "BUY" ? "bg-buy/10 border-buy/20" : "bg-sell/10 border-sell/20",
            )}
          >
            <h3 id="order-modify-title" className="text-sm font-semibold flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4" />
              Modify {order.side} {order.type} — {order.symbolName}
            </h3>
            <button aria-label="Close order editor" disabled={saving} onClick={onClose} className="text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="px-5 py-4 space-y-3">
            <div>
              <label htmlFor="order-price" className="text-[11px] text-muted-foreground uppercase tracking-wider">
                Price
              </label>
              <input
                id="order-price"
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full mt-1 text-sm font-mono"
                step="0.00001"
              />
            </div>
            <div>
              <label htmlFor="order-quantity" className="text-[11px] text-muted-foreground uppercase tracking-wider">
                Quantity ({unitLabelCap})
              </label>
              <input
                id="order-quantity"
                type="number"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full mt-1 text-sm font-mono"
                step={isFutures ? "1" : "0.01"}
                min={isFutures ? "1" : "0.01"}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="order-tp" className="text-[11px] text-muted-foreground uppercase tracking-wider">
                  Take Profit
                </label>
                <input
                  id="order-tp"
                  type="number"
                  value={tp}
                  onChange={(e) => setTp(e.target.value)}
                  className="w-full mt-1 text-sm font-mono"
                  step="0.00001"
                />
              </div>
              <div>
                <label htmlFor="order-sl" className="text-[11px] text-muted-foreground uppercase tracking-wider">
                  Stop Loss
                </label>
                <input
                  id="order-sl"
                  type="number"
                  value={sl}
                  onChange={(e) => setSl(e.target.value)}
                  className="w-full mt-1 text-sm font-mono"
                  step="0.00001"
                />
              </div>
            </div>

            {tick && (
              <div className="text-[11px] text-muted-foreground flex gap-3">
                <span>
                  Bid: <span className="font-mono text-sell">{formatNumber(tick.bid, 5)}</span>
                </span>
                <span>
                  Ask: <span className="font-mono text-buy">{formatNumber(tick.ask, 5)}</span>
                </span>
              </div>
            )}
          </div>

          <div className="px-5 py-3 border-t border-border/40 flex gap-2">
            <Button variant="outline" className="flex-1" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="default"
              className="flex-1"
              onClick={handleSave}
              disabled={saving}
              loading={saving}
            >
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
