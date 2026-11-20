import { describe, expect, it } from "vitest";
import { summarizeBacktest, type BacktestTrade } from "./ninja-backtest.ts";
const trade = (pnl: number, fees = 1): BacktestTrade => ({ entryTime: 1, exitTime: 2, side: "long", entry: 10, exit: 10, quantity: 1, fees, pnl, reason: "end", bothLevelsTouched: false, openBeyondStop: false });
describe("closed-trade backtest statistics", () => {
  it("calculates net results, win rate including flats, profit factor and close-to-close drawdown", () => {
    const s = summarizeBacktest([trade(10), trade(-4, 2), trade(0), trade(-8), trade(5)]);
    expect(s).toEqual({ simulatedCloses: 5, netPnl: 3, totalFees: 6, maximumRealisedDrawdown: 12, winningCloses: 2, losingCloses: 2, breakevenCloses: 1, winRate: 0.4, averageNetPnl: 0.6, profitFactor: 1.25 });
  });
  it("keeps undefined statistics null for no trades or no losses", () => {
    expect(summarizeBacktest([])).toMatchObject({ winRate: null, averageNetPnl: null, profitFactor: null, maximumRealisedDrawdown: 0 });
    expect(summarizeBacktest([trade(0), trade(2)])).toMatchObject({ winRate: 0.5, averageNetPnl: 1, profitFactor: null });
    expect(summarizeBacktest([trade(-2)])).toMatchObject({ profitFactor: 0, maximumRealisedDrawdown: 2 });
  });
});
