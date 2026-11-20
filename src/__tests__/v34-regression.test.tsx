import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { api } from "../services/api.ts";
import { setAdapter } from "../adapter/registry.ts";
import { createDemoAdapter } from "../adapter/demo.ts";
import { useChartDrawings } from "../hooks/useChartDrawings.ts";
import * as engine from "../services/demo/engine.ts";
import { __resetBus, DEMO_CHANNELS, subscribeChannel } from "../services/demo/bus.ts";
import type { DrawingLine } from "../pages/trading/constants.ts";

let restore: (() => void) | undefined;
afterEach(() => { restore?.(); restore = undefined; vi.restoreAllMocks(); });
beforeEach(() => { engine.__resetForTests(); __resetBus(); engine.mark("BTCUSD", 100); });
const drawing = (id: string) => ({ id }) as DrawingLine;

describe("marketable paper limits", () => {
  it.each([["BUY",120,110], ["SELL",80,90]] as const)("rejects %s protection crossed at immediate fill without creating an order", (side,price,stopLoss) => {
    const events=vi.fn(); const off=subscribeChannel(DEMO_CHANNELS.orders,events);
    expect(() => engine.placeOrder({accountId:"demo",symbol:"BTCUSD",side,type:"LIMIT",quantity:1,price,stopLoss})).toThrow(/Stop-loss/);
    expect(engine.getPositions()).toHaveLength(0); expect(engine.getOrders()).toHaveLength(0); expect(events).not.toHaveBeenCalled(); off();
  });
  it.each([["BUY",120,90], ["SELL",80,110]] as const)("allows %s valid protection at both limit and fill", (side,price,stopLoss) => {
    const order=engine.placeOrder({accountId:"demo",symbol:"BTCUSD",side,type:"LIMIT",quantity:1,price,stopLoss});
    expect(order.status).toBe("FILLED"); expect(engine.getPositions()[0]).toMatchObject({entryPrice:100,stopLoss});
  });
});

describe("drawing load safety", () => {
  it("does not apply edits or history until a delayed load has completed", async () => {
    let resolve!: (drawings:DrawingLine[])=>void; const pending=new Promise<DrawingLine[]>(r=>{resolve=r});
    vi.spyOn(api.chartDrawings,"list").mockReturnValue(pending);
    const save=vi.spyOn(api.chartDrawings,"save").mockResolvedValue({saved:true});
    const {result}=renderHook(()=>useChartDrawings("BTCUSD","1h"));
    act(()=>{result.current.addDrawing(drawing("new")); result.current.clearDrawings(); result.current.undo();});
    expect(result.current.drawingReady).toBe(false); expect(save).not.toHaveBeenCalled();
    await act(async()=>resolve([drawing("old")])); expect(result.current.drawingReady).toBe(true);
    expect(result.current.drawings.map(d=>d.id)).toEqual(["old"]);
    act(()=>result.current.addDrawing(drawing("new"))); expect(result.current.drawings.map(d=>d.id)).toEqual(["old","new"]); expect(save).toHaveBeenCalledOnce();
  });
  it("blocks edits on failed reads, and does not reuse the prior symbol's history on a switch", async () => {
    let second!: (d:DrawingLine[])=>void; const pending=new Promise<DrawingLine[]>(r=>{second=r});
    vi.spyOn(api.chartDrawings,"list").mockResolvedValueOnce([drawing("btc")]).mockReturnValueOnce(pending).mockRejectedValueOnce(Error("read"));
    const save=vi.spyOn(api.chartDrawings,"save").mockResolvedValue({saved:true});
    const {result,rerender}=renderHook(({symbol})=>useChartDrawings(symbol,"1h"),{initialProps:{symbol:"BTCUSD"}});
    await waitFor(()=>expect(result.current.drawingReady).toBe(true)); rerender({symbol:"ETHUSD"});
    act(()=>{result.current.addDrawing(drawing("early"));result.current.undo();}); expect(save).not.toHaveBeenCalled();
    await act(async()=>second([drawing("eth")])); expect(result.current.drawings.map(d=>d.id)).toEqual(["eth"]);
    rerender({symbol:"SOLUSD"}); await waitFor(()=>expect(result.current.drawingSaveError).toBe(true));
    act(()=>result.current.addDrawing(drawing("unsafe"))); expect(save).not.toHaveBeenCalled(); expect(result.current.drawingReady).toBe(false);
  });
  it("keeps A unready on a rapid A-B-A switch until the new A read completes", async () => {
    let resolveB!: (d:DrawingLine[])=>void; let resolveA!: (d:DrawingLine[])=>void;
    const b=new Promise<DrawingLine[]>(r=>{resolveB=r}); const a=new Promise<DrawingLine[]>(r=>{resolveA=r});
    vi.spyOn(api.chartDrawings,"list").mockResolvedValueOnce([drawing("old-a")]).mockReturnValueOnce(b).mockReturnValueOnce(a);
    const {result,rerender}=renderHook(({symbol})=>useChartDrawings(symbol,"1h"),{initialProps:{symbol:"BTCUSD"}});
    await waitFor(()=>expect(result.current.drawingReady).toBe(true));
    rerender({symbol:"ETHUSD"}); rerender({symbol:"BTCUSD"});
    expect(result.current.drawingReady).toBe(false); expect(result.current.drawings).toEqual([]);
    await act(async()=>resolveB([drawing("old-b")])); expect(result.current.drawingReady).toBe(false);
    await act(async()=>resolveA([drawing("new-a")])); expect(result.current.drawings.map(d=>d.id)).toEqual(["new-a"]);
  });
  it("waits for an earlier same-symbol write before loading",async()=>{
    let release!:()=>void;const gate=new Promise<void>(r=>{release=r});let value="[]";
    const a=createDemoAdapter();restore=setAdapter({...a,storage:{get:()=>value,set:async(_k,v)=>{await gate;value=v},remove:()=>{}}});
    const write=api.chartDrawings.save("BTCUSD","1h",drawing("a"));const read=api.chartDrawings.list("BTCUSD");
    release();await write;expect((await read).map(d=>d.id)).toEqual(["a"]);
  });
});

describe("journal persistence",()=>{
  it("serializes concurrent writes, and reads after queued writes",async()=>{
    let value="[]"; const a=createDemoAdapter();restore=setAdapter({...a,storage:{get:()=>value,set:(_k,v)=>{value=v},remove:()=>{}}});
    const [first,second]=await Promise.all([api.createJournalEntry({accountId:"demo",notes:"first"}),api.createJournalEntry({accountId:"demo",notes:"second"})]);
    await Promise.all([api.updateJournalEntry(first.id,{notes:"updated"}),api.deleteJournalEntry(second.id)]);
    expect(JSON.parse(value).map((e:{notes:string})=>e.notes)).toEqual(["updated"]);
  });
  it("does not overwrite malformed journal and recovers the queue after an error",async()=>{
    let value='{"bad":true}';const a=createDemoAdapter();restore=setAdapter({...a,storage:{get:()=>value,set:(_k,v)=>{value=v},remove:()=>{}}});
    await expect(api.createJournalEntry({accountId:"demo"})).rejects.toThrow(/invalid/);expect(value).toBe('{"bad":true}');
    value="[]";await expect(api.createJournalEntry({accountId:"demo",notes:"safe"})).resolves.toMatchObject({notes:"safe"});
  });
});
