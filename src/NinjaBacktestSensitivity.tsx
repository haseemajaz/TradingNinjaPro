import { useState } from "react";
import { higherCostScenario, sensitivityReport, type SensitivitySnapshot } from "./ninja-backtest-sensitivity.ts";
import type { BacktestTrade, summarizeBacktest } from "./ninja-backtest.ts";
import { downloadText } from "./ninja-workspace.ts";

type Summary = ReturnType<typeof summarizeBacktest>;
const money = (value: number) => `${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(value) > 0 && Math.abs(value) < 0.01 ? 6 : 2 })} USDT`;
const percent = (value: number | null) => value == null ? "—" : `${(value * 100).toFixed(1)}%`;

export function NinjaBacktestSensitivity({ snapshot, baseline, baselineTrades, context }: { snapshot: SensitivitySnapshot; baseline: Summary; baselineTrades: BacktestTrade[]; context: { dataMode: string; runAt: string; staleAtRun: boolean } }) {
  const [scenario, setScenario] = useState<ReturnType<typeof higherCostScenario> | null>(null);
  const [error, setError] = useState("");
  const compare = () => { try { setError(""); setScenario(higherCostScenario(snapshot)); } catch (e) { setScenario(null); setError(e instanceof Error ? e.message : "Comparison unavailable."); } };
  const unchanged = scenario && scenario.feePercent === snapshot.config.feePercent && scenario.slippagePercent === snapshot.config.slippagePercent;
  return <section className="tnp-sensitivity" aria-labelledby="sensitivity-title">
    <span className="tnp-eyebrow">ASSUMPTION CHECK</span><h4 id="sensitivity-title" tabIndex={-1}>Higher-cost scenario</h4>
    <p>Re-run this simulation on the same completed bars and rules with fee and adverse slippage each doubled, capped at 5% per fill. Zero remains zero. No new market data is requested.</p>
    <button onClick={compare}>{scenario ? "Recalculate comparison" : "Compare higher costs"}</button>
    {error && <p role="status">{error}</p>}
    {scenario && <div className="tnp-sensitivity-results" aria-live="polite">
      <div className="tnp-sensitivity-assumptions"><div><span>Original per fill</span><strong>Fee {snapshot.config.feePercent}% · Slippage {snapshot.config.slippagePercent}%</strong></div><div><span>Higher-cost per fill</span><strong>Fee {scenario.feePercent}% · Slippage {scenario.slippagePercent}%</strong></div></div>
      {unchanged && <p className="tnp-analysis-note">Both assumptions are unchanged after doubling and the 5% cap, so this comparison uses the original costs.</p>}
      <dl className="tnp-sensitivity-grid">{[
        ["Net P&L", money(baseline.netPnl), money(scenario.summary.netPnl)],
        ["Simulated closes", String(baseline.simulatedCloses), String(scenario.summary.simulatedCloses)],
        ["Win rate", percent(baseline.winRate), percent(scenario.summary.winRate)],
        ["Realised drawdown", money(baseline.maximumRealisedDrawdown), money(scenario.summary.maximumRealisedDrawdown)],
      ].map(([label, original, higher]) => <div key={label}><dt>{label}</dt><dd><span>Original <strong>{original}</strong></span><span>Higher cost <strong>{higher}</strong></span></dd></div>)}</dl>
      <p className="tnp-sensitivity-note">Slippage can change entry-based stop and target levels, exit bars and later entries, so this re-runs the model; differences are not just extra fees. Both runs retain the same evaluation boundary, quantity and model rules. Drawdown is realised-only; spread, liquidity, funding and market impact are not modeled. This is a historical sensitivity check, not a forecast or advice.</p>
      <div className="tnp-sensitivity-export"><div><strong>Save this matched comparison</strong><p>Download both runs, their assumptions and the exact completed candles used. This separate research report includes the plan name and market data, but not plan notes or checklist. It is not an account backup or an importable file; handle it privately and check data-use rights before sharing.</p></div><button onClick={() => downloadText("tradingninjapro-cost-comparison.json", JSON.stringify(sensitivityReport(snapshot, baselineTrades, scenario, context), null, 2))}>Download comparison (JSON)</button></div>
      <p className="tnp-sensitivity-note">The original results JSON and trade CSV contain only the original run; the separate comparison report includes both. Re-running later can request a different sample.</p>
    </div>}
  </section>;
}
