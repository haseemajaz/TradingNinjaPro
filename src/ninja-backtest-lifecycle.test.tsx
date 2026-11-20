import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NinjaBacktest } from "./NinjaBacktest.tsx";
import { createDemoAdapter } from "./adapter/demo.ts";
import { newPlan, type StrategyPlan } from "./ninja-workspace.ts";
import type { Candle } from "./services/schemas.ts";

const makePlan = (): StrategyPlan => ({...newPlan(), name:"Lifecycle plan", conditions:["close-above-sma20"]});
const bars = (): Candle[] => Array.from({length:40},(_,i)=>({time:1700000000 + i*3600,open:100,high:101,low:99,close:100,volume:1}));
function deferred<T>() { let resolve!: (x:T) => void; let reject!: (error:Error) => void; const promise = new Promise<T>((yes,no)=>{resolve=yes;reject=no;}); return {promise,resolve,reject}; }
const choose = (p: StrategyPlan) => fireEvent.change(screen.getByLabelText("Saved crypto plan"), {target:{value:p.id}});
const run = () => fireEvent.click(screen.getByRole("button",{name:"Run backtest"}));
afterEach(cleanup);

describe("backtest request lifecycle", () => {
  it("previews the saved simulation rules and makes fixed quantity explicit", () => {
    const p=makePlan(), a=createDemoAdapter();
    render(<NinjaBacktest plans={[p]} adapter={a} demo />);
    expect(screen.queryByRole("region",{name:"Review the selected plan"})).toBeNull(); choose(p);
    const preview=screen.getByRole("region",{name:"Review the selected plan"});
    expect(preview).toHaveTextContent("Lifecycle plan"); expect(preview).toHaveTextContent("BTC/USDT · 1h");
    expect(preview).toHaveTextContent(`${p.stopPercent}%`); expect(preview).toHaveTextContent(`${p.targetR}R`);
    expect(within(preview).getByText("Close is above SMA 20")).toBeInTheDocument();
    expect(preview).toHaveTextContent("not the plan’s risk percentage");
  });
  it("stops waiting and ignores a late result, then permits a new run", async () => {
    const p=makePlan(), a=createDemoAdapter(), old=deferred<Candle[]>(), next=deferred<Candle[]>();
    a.marketData.getCandles=vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
    render(<NinjaBacktest plans={[p]} adapter={a} demo />); choose(p); run();
    expect(screen.getByRole("status")).toHaveTextContent("does not cancel the provider request");
    fireEvent.click(screen.getByRole("button",{name:"Stop waiting"}));
    expect(screen.getByRole("status")).toHaveTextContent("result will be ignored"); expect(screen.getByRole("button",{name:"Run backtest"})).toHaveFocus();
    fireEvent.change(screen.getByLabelText("Fee per fill (%)"),{target:{value:"0.2"}}); expect(screen.queryByRole("status")).toBeNull(); run();
    await act(async()=>{old.resolve(bars()); await old.promise;});
    expect(screen.getByRole("button",{name:"Running…"})).toBeDisabled(); expect(screen.queryByText("SIMULATION RESULTS")).toBeNull();
    await act(async()=>{next.resolve(bars()); await next.promise;});
    expect(await screen.findByText("SIMULATION RESULTS")).toBeInTheDocument(); expect(a.marketData.getCandles).toHaveBeenCalledTimes(2);
  });
  it("ignores a late rejection after stop, without clearing a newer run", async () => {
    const p=makePlan(), a=createDemoAdapter(), old=deferred<Candle[]>(), next=deferred<Candle[]>();
    a.marketData.getCandles=vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
    render(<NinjaBacktest plans={[p]} adapter={a} demo />); choose(p); run(); fireEvent.click(screen.getByRole("button",{name:"Stop waiting"})); run();
    await act(async()=>{old.reject(new Error("old provider failure")); await old.promise.catch(()=>{});});
    expect(screen.queryByText("old provider failure")).toBeNull(); expect(screen.getByRole("button",{name:"Running…"})).toBeDisabled();
    await act(async()=>{next.resolve(bars()); await next.promise;}); expect(await screen.findByText("SIMULATION RESULTS")).toBeInTheDocument();
  });
  it("invalidates an in-flight request when a selected plan changes or disappears", async () => {
    const p=makePlan(), a=createDemoAdapter(), old=deferred<Candle[]>(); a.marketData.getCandles=vi.fn().mockReturnValue(old.promise);
    const view=render(<NinjaBacktest plans={[p]} adapter={a} demo />); choose(p); run();
    view.rerender(<NinjaBacktest plans={[{...p, stopPercent:p.stopPercent + 1}]} adapter={a} demo />);
    expect(screen.getByRole("status")).toHaveTextContent("selected plan or data source changed");
    expect(screen.getByRole("button",{name:"Run backtest"})).toBeEnabled();
    await act(async()=>{old.resolve(bars()); await old.promise;}); expect(screen.queryByText("SIMULATION RESULTS")).toBeNull();
    view.rerender(<NinjaBacktest plans={[]} adapter={a} demo />);
    expect(screen.getByRole("button",{name:"Run backtest"})).toBeDisabled();
  });
  it.each([
    ["name", (p:StrategyPlan) => ({...p,name:"Changed"})],
    ["asset", (p:StrategyPlan) => ({...p,asset:"ETHUSD"})],
    ["timeframe", (p:StrategyPlan) => ({...p,timeframe:"4h" as const})],
    ["side", (p:StrategyPlan) => ({...p,side:"short" as const})],
    ["conditions", (p:StrategyPlan) => ({...p,conditions:["rsi-below-30"] as StrategyPlan["conditions"]})],
    ["target", (p:StrategyPlan) => ({...p,targetR:p.targetR+1})],
  ])("ignores an old response after the plan %s changes", async (_label, change) => {
    const p=makePlan(), a=createDemoAdapter(), pending=deferred<Candle[]>(); a.marketData.getCandles=vi.fn().mockReturnValue(pending.promise);
    const view=render(<NinjaBacktest plans={[p]} adapter={a} demo />); choose(p); run();
    view.rerender(<NinjaBacktest plans={[change(p)]} adapter={a} demo />);
    await act(async()=>{pending.resolve(bars()); await pending.promise;});
    expect(screen.queryByText("SIMULATION RESULTS")).toBeNull(); expect(screen.getByRole("status")).toHaveTextContent("Run the backtest again");
  });
  it("ignores an in-flight response after the data mode changes", async () => {
    const p=makePlan(), a=createDemoAdapter(), pending=deferred<Candle[]>(); a.marketData.getCandles=vi.fn().mockReturnValue(pending.promise);
    const view=render(<NinjaBacktest plans={[p]} adapter={a} demo />); choose(p); run(); view.rerender(<NinjaBacktest plans={[p]} adapter={a} demo={false} />);
    await act(async()=>{pending.resolve(bars()); await pending.promise;}); expect(screen.queryByText("SIMULATION RESULTS")).toBeNull();
  });
  it("invalidates a completed result after a relevant plan or adapter change but not unrelated edits", async () => {
    const p=makePlan(), a=createDemoAdapter(); a.marketData.getCandles=vi.fn(async()=>bars());
    const view=render(<NinjaBacktest plans={[p]} adapter={a} demo />); choose(p); run(); await screen.findByText("SIMULATION RESULTS");
    view.rerender(<NinjaBacktest plans={[{...p,notes:"new note",riskPercent:2,checked:["risk-reviewed"]}]} adapter={a} demo />);
    expect(screen.getByText("SIMULATION RESULTS")).toBeInTheDocument();
    view.rerender(<NinjaBacktest plans={[{...p,name:"Changed name"}]} adapter={a} demo />);
    expect(screen.queryByText("SIMULATION RESULTS")).toBeNull(); expect(screen.getByRole("status")).toHaveTextContent("Run the backtest again");
    run(); await screen.findByText("SIMULATION RESULTS");
    view.rerender(<NinjaBacktest plans={[{...p,name:"Changed name"}]} adapter={createDemoAdapter()} demo={false} />);
    expect(screen.queryByText("SIMULATION RESULTS")).toBeNull();
  });
  it("ignores completion after unmount and can recover from a normal provider error", async () => {
    const p=makePlan(), a=createDemoAdapter(), pending=deferred<Candle[]>(); a.marketData.getCandles=vi.fn().mockReturnValueOnce(pending.promise).mockRejectedValueOnce(new Error("Provider unavailable"));
    const view=render(<NinjaBacktest plans={[p]} adapter={a} demo />); choose(p); run(); view.unmount();
    await act(async()=>{pending.resolve(bars()); await pending.promise;});
    render(<NinjaBacktest plans={[p]} adapter={a} demo />); choose(p); run();
    await waitFor(()=>expect(screen.getByRole("status")).toHaveTextContent("Provider unavailable"));
    expect(screen.getByRole("button",{name:"Run backtest"})).toBeEnabled();
  });
});
