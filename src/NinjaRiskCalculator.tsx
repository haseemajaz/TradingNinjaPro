import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { assessRiskQuantity, calculateRisk, type RiskInputs } from "./ninja-risk.ts";
import * as engine from "./services/demo/engine.ts";

function number(value: string) { return value.trim() === "" ? NaN : Number(value); }
function display(value: number, digits = 2) {
  // Preserve tiny nonzero values rather than displaying a misleading zero.
  if (value !== 0 && (Math.abs(value) < 10 ** -digits || Math.abs(value) >= 1e12)) return value.toExponential(4);
  return value.toLocaleString(undefined, { maximumFractionDigits: digits });
}
export function NinjaRiskCalculator({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const model = engine.getExecutionModel();
  const [side, setSide] = useState<RiskInputs["side"]>("long");
  const [balance, setBalance] = useState("10000"), [risk, setRisk] = useState("1"), [entry, setEntry] = useState("100"), [stop, setStop] = useState("98"), [target, setTarget] = useState(""), [contract, setContract] = useState("1"), [fee, setFee] = useState(String(model.commissionBps)), [slippage, setSlippage] = useState(String(model.slippageBps)), [leverage, setLeverage] = useState(String(model.leverageByAssetClass.CRYPTO ?? model.leverageByAssetClass.default ?? 100)), [quantity, setQuantity] = useState("");
  const inputs: RiskInputs = { balance: number(balance), riskPercent: number(risk), side, entry: number(entry), stop: number(stop), target: target.trim() === "" ? null : number(target), contractSize: number(contract), feeBps: number(fee), slippageBps: number(slippage), leverage: number(leverage) };
  let result: ReturnType<typeof calculateRisk> | null = null, error = "";
  let check: ReturnType<typeof assessRiskQuantity> | null = null, checkError = "";
  try { result = calculateRisk(inputs); } catch (e) { error = e instanceof Error ? e.message : "Check the inputs."; }
  if (result && quantity.trim()) {
    try { check = assessRiskQuantity(inputs, number(quantity)); } catch (e) { checkError = e instanceof Error ? e.message : "Check the quantity."; }
  }
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog className="tnp-dialog tnp-risk-dialog" ref={dialog} onCancel={close} onClose={close} aria-labelledby="risk-title">
    <div className="tnp-dialog-heading"><div><span className="tnp-eyebrow">POSITION PLANNING</span><h2 id="risk-title">Plan your risk</h2></div><button aria-label="Close risk calculator" onClick={close}><X /></button></div>
    <p>Scenario for a linear instrument whose quote currency matches the account currency. Estimates only; this does not place or change trades.</p>
    <h3>Account and prices</h3>
    <div className="tnp-risk-fields"><label>Direction<select value={side} onChange={(e) => setSide(e.target.value as RiskInputs["side"])}><option value="long">Long</option><option value="short">Short</option></select></label>{([
      ["Account balance", balance, setBalance], ["Risk per trade (%)", risk, setRisk], ["Entry price", entry, setEntry], ["Stop price", stop, setStop], ["Target price (optional)", target, setTarget],
    ] as const).map(([label, value, setter]) => <label key={label}>{label}<input type="number" min="0" step="any" value={value} onChange={(e) => setter(e.target.value)} /></label>)}</div>
    <h3>Execution assumptions</h3>
    <div className="tnp-risk-fields">{([
      ["Contract size per unit", contract, setContract], ["Fee per fill (bps)", fee, setFee], ["Adverse slippage per fill (bps)", slippage, setSlippage], ["Assumed leverage", leverage, setLeverage],
    ] as const).map(([label, value, setter]) => <label key={label}>{label}<input type="number" min="0" step="any" value={value} onChange={(e) => setter(e.target.value)} /></label>)}</div>
    <div className="tnp-risk-result" aria-live="polite">{result ? <><h3>Estimated scenario</h3><span>Risk budget <b>{display(result.budget)}</b></span><span>Estimated units <b>{display(result.units, 8)}</b></span><span>Assumed entry / stop fill <b>{display(result.entryFill, 8)} / {display(result.stopFill, 8)}</b></span><span>Entry notional <b>{display(result.notional)}</b></span><span>Estimated initial margin <b>{display(result.margin)}</b></span>{result.targetPnl !== null && <><span>Net P&amp;L at target <b>{display(result.targetPnl)}</b></span><span>Net reward / risk <b>{display(result.rewardRisk!, 2)}R</b></span>{result.targetPnl <= 0 && <p className="tnp-risk-warning">The target outcome is zero or negative after modeled costs.</p>}</>}{result.margin > inputs.balance && <p className="tnp-risk-warning">Estimated initial margin exceeds the entered balance; this position may not be affordable.</p>}<p>Figures are rounded for display. The estimated size is not rounded down to an exchange increment.</p></> : <p>{error}</p>}</div>
    <section className="tnp-quantity-check" aria-labelledby="quantity-check-title"><span className="tnp-eyebrow">OPTIONAL CHECK</span><h3 id="quantity-check-title">Check a specific quantity</h3><p>Enter the size you intend to review, for example after rounding down to an allowed increment. This does not verify exchange rules.</p>
      <label>Quantity to check (optional)<input type="number" min="0" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} /></label>
      <div aria-live="polite">{!result && quantity.trim() ? <p>Correct the scenario inputs to check this quantity.</p> : checkError ? <p>{checkError}</p> : check ? <><div className="tnp-quantity-metrics"><div><span>Modeled loss at stop</span><strong>{display(check.loss)}</strong><small>{check.withinRiskBudget ? "Within modeled risk budget" : "Above modeled risk budget"} · budget {display(check.budget)}</small></div><div><span>Estimated initial margin</span><strong>{display(check.margin)}</strong><small>{check.withinBalance ? "Within entered balance" : "Above entered balance"} · balance {display(check.balance)}</small></div></div><p>Comparisons use unrounded floating-point values; allow a safety buffer. This is not a guarantee of affordability or maximum loss.</p></> : <p>Leave blank if you do not need a quantity check.</p>}</div>
    </section>
    <p className="tnp-fine">1 basis point (bp) = 0.01%. Fees and adverse slippage are applied at entry and exit; include spread in the slippage assumption if needed. Excludes funding, taxes, exchange increments and liquidation; round position sizes down to the permitted increment. Stops can gap and losses can exceed the budget. Fee, slippage and leverage start from your paper account's execution model (v{model.version}); edit them to test other assumptions. This calculator does not place or change trades.</p>
    <div className="tnp-risk-footer"><button onClick={close}>Close calculator</button></div>
  </dialog>;
}
