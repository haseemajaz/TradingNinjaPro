import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { runBacktest, runTargetFirstInsideBacktest, summarizeBacktest } from "./ninja-backtest.ts";
import { compareIntrabarOrder, countInteriorAmbiguities } from "./ninja-backtest-order.ts";
import { NinjaBacktest } from "./NinjaBacktest.tsx";
import { createDemoAdapter } from "./adapter/demo.ts";
import { NinjaBacktestOrder } from "./NinjaBacktestOrder.tsx";
import { newPlan, type StrategyPlan } from "./ninja-workspace.ts";
import type { CandleData } from "./lib/indicators.ts";

const bars = (): CandleData[] => Array.from({length: 35}, (_, i) => ({time: 1700000000 + i * 3600, open: i < 19 ? 99 : 100, high: i < 19 ? 99.5 : 100.5, low: i < 19 ? 98.5 : 99.5, close: i < 19 ? 99 : 100, volume: 1}));
const plan = () => ({...newPlan(), conditions: ["close-above-sma20"] as const, stopPercent: 1, targetR: 1});
const config = {quantity: 1, feePercent: 0, slippagePercent: 0, startSignalIndex: 0};
const makePlan = (): StrategyPlan => ({...plan(), conditions: [...plan().conditions]});
afterEach(cleanup);
describe("intrabar ordering sensitivity", () => {
  it.each(["long", "short"] as const)("replays an interior-open ambiguous %s exit at target rather than stop", side => {
    const data = bars(); data[20] = {...data[20]!, high: 102, low: 98};
    const p = {...makePlan(), side}; const snapshot = {id: 1, bars: data, plan: p, config};
    const original = runBacktest(data, p, config); const alternative = compareIntrabarOrder(snapshot);
    expect(original[0]).toMatchObject({reason: "stop", exit: side === "long" ? 99 : 101, bothLevelsTouched: true});
    expect(alternative.trades[0]).toMatchObject({reason: "target", exit: side === "long" ? 101 : 99, bothLevelsTouched: true});
    expect(countInteriorAmbiguities(original, snapshot)).toBe(1); expect(countInteriorAmbiguities(alternative.trades, snapshot)).toBe(1);
    expect(alternative.summary).toEqual(summarizeBacktest(alternative.trades));
    expect(alternative.trades.map(t => [t.entryTime,t.exitTime,t.entry,t.quantity])).toEqual(original.map(t => [t.entryTime,t.exitTime,t.entry,t.quantity]));
  });
  it.each([98,99,101,102])("retains stop-first if the open equals or lies outside a level (%s)", open => {
    const data = bars(); data[21] = {...data[21]!,open,high: 102,low: 98,close: 100};
    const p = makePlan(); const original = runBacktest(data,p,config); const alternate = runTargetFirstInsideBacktest(data,p,config);
    expect(original[0]).toMatchObject({reason:"stop",bothLevelsTouched:true}); expect(alternate[0]).toEqual(original[0]);
    expect(countInteriorAmbiguities(original,{id:1,bars:data,plan:p,config})).toBe(0);
  });
  it("keeps the standard model unchanged, preserves inputs and respects evaluation boundary and costs", () => {
    const data=bars(); data[28]={...data[28]!,high:102,low:98}; const p=makePlan(); const cfg={...config,startSignalIndex:27,feePercent:0.1,slippagePercent:0.05};
    const snapshot={id:1,bars:data,plan:p,config:cfg}; const before=JSON.stringify(snapshot);
    const standard=runBacktest(data,p,cfg); const alternative=compareIntrabarOrder(snapshot);
    expect(standard[0]!.entryTime).toBe(data[28]!.time); expect(alternative.trades[0]!.reason).toBe("target");
    expect(alternative.trades[0]!.fees).toBeGreaterThan(0); expect(JSON.stringify(snapshot)).toBe(before); expect(runBacktest(data,p,cfg)).toEqual(standard);
  });
  it("agrees when no ambiguous exits occur and handles no trades", () => {
    const data=bars(), p={...makePlan(),stopPercent:20,targetR:2}; const snapshot={id:1,bars:data,plan:p,config};
    expect(compareIntrabarOrder(snapshot).trades).toEqual(runBacktest(data,p,config));
    const none={...snapshot,plan:{...p,conditions:["rsi-below-30"] as StrategyPlan["conditions"]}};
    expect(compareIntrabarOrder(none).trades).toEqual([]);
  });
  it("presents the rule, separate counts, limitations and unavailable rate", () => {
    const data=bars(), p={...makePlan(),conditions:["rsi-below-30"] as StrategyPlan["conditions"]};
    const snapshot={id:1,bars:data,plan:p,config}; const baseline=runBacktest(data,p,config);
    render(<NinjaBacktestOrder snapshot={snapshot} baseline={summarizeBacktest(baseline)} baselineTrades={baseline}/>);
    const region=screen.getByRole("region",{name:"What if the target came first?"}); fireEvent.click(within(region).getByRole("button",{name:"Compare exit ordering"}));
    expect(region).toHaveTextContent("Interior-open, both-level exits: 0"); expect(region).toHaveTextContent("not a best/worst bound"); expect(region).toHaveTextContent("strictly between");
    expect(within(region).getAllByText("—")).toHaveLength(2);
  });
  it("computes target and stop fees and net outcomes from the same entry", () => {
    const data = bars(); data[20] = {...data[20]!,high:102,low:98};
    const p = makePlan(); const cost = {...config,feePercent:1};
    const original = runBacktest(data,p,cost)[0]!; const alternate = runTargetFirstInsideBacktest(data,p,cost)[0]!;
    expect(original.fees).toBeCloseTo(1.99); expect(original.pnl).toBeCloseTo(-2.99);
    expect(alternate.fees).toBeCloseTo(2.01); expect(alternate.pnl).toBeCloseTo(-1.01);
  });
  it("uses the captured bars without refetching and clears when input changes", async () => {
    const data = bars(), p = makePlan(), adapter = createDemoAdapter();
    const fetch = vi.fn(async () => data.map(c => ({...c, volume:c.volume ?? 0}))); adapter.marketData.getCandles = fetch;
    render(<NinjaBacktest plans={[p]} adapter={adapter} demo />);
    fireEvent.change(screen.getByLabelText("Saved crypto plan"), {target:{value:p.id}});
    fireEvent.click(screen.getByRole("button",{name:"Run backtest"}));
    fireEvent.click(await screen.findByRole("button",{name:"Compare exit ordering"}));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button",{name:"Recalculate ordering comparison"})).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Fee per fill (%)"),{target:{value:"0.3"}});
    expect(screen.queryByRole("region",{name:"What if the target came first?"})).toBeNull();
  });
  it("rejects unrepresentable trade levels instead of inventing zero-distance stops", () => {
    const data=bars(); data[20]={...data[20]!,open:Number.MIN_VALUE,low:Number.MIN_VALUE,high:100,close:100};
    expect(() => runBacktest(data,makePlan(),config)).toThrow(/cannot be represented/);
    expect(() => runTargetFirstInsideBacktest(data,makePlan(),config)).toThrow(/cannot be represented/);
  });
});
