/** Check numerical consistency with this source version; this is not authentication or validation of market data. */
import { readFile, stat } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const file = process.argv[2];
let server;
try {
  if (!file || process.argv.length !== 3) throw new Error('Usage: node scripts/verify-period-report.mjs <period-comparison.json>');
  const info = await stat(file);
  if (!info.isFile() || info.size > 5 * 1024 * 1024) throw new Error('Report must be a file no larger than 5 MiB.');
  const report = JSON.parse(await readFile(file, 'utf8'));
  if (!report || report.format !== 'TradingNinjaPro.period-comparison.v1' || report.engine !== 'TradingNinjaPro.backtest-engine.v1') throw new Error('Unsupported report or engine label.');
  const { candles, boundary, earlier, recent, plan } = report;
  if (!Array.isArray(candles) || candles.length < 40 || candles.length > 1000 || boundary !== Math.floor(candles.length * 0.75) || !earlier || !recent || !plan || !earlier.config || !recent.config) throw new Error('Invalid period report structure or boundary.');
  const consistentPeriod = (part, first, last, count, start) => part.first === first && part.last === last && part.count === count && part.config.startSignalIndex === start;
  if (!candles[0] || !candles[boundary-1] || !candles[boundary] || !candles.at(-1) ||
      !consistentPeriod(earlier, candles[0].time, candles[boundary-1].time, boundary, 0) ||
      !consistentPeriod(recent, candles[boundary].time, candles.at(-1).time, candles.length-boundary, boundary) ||
      !['quantity','feePercent','slippagePercent'].every(key => earlier.config[key] === recent.config[key])) throw new Error('Stored period metadata or assumptions disagree.');
  server = await createServer({ root, configFile: false, appType: 'custom', server: { middlewareMode: true, watch: { ignored: ['**/*'] } }, logLevel: 'error' });
  const { runBacktest, summarizeBacktest } = await server.ssrLoadModule('/src/ninja-backtest.ts');
  const firstTrades = runBacktest(candles.slice(0,boundary), plan, earlier.config);
  const recentTrades = runBacktest(candles, plan, recent.config);
  // Compare JSON-normalized values, including JSON's normalization of negative zero.
  const jsonValue = value => JSON.parse(JSON.stringify(value));
  if (!isDeepStrictEqual(jsonValue(firstTrades), earlier.trades) || !isDeepStrictEqual(jsonValue(recentTrades), recent.trades) ||
      !isDeepStrictEqual(jsonValue(summarizeBacktest(firstTrades)), earlier.summary) || !isDeepStrictEqual(jsonValue(summarizeBacktest(recentTrades)), recent.summary)) throw new Error('Recomputed trades or summaries differ from the stored report.');
  console.log('Both period trade lists and summaries match this source engine.');
  console.log('This is a consistency check only: it does not authenticate the file, verify market data, or establish profitability.');
} catch (error) {
  console.error(`Period report check failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  process.exitCode = 1;
} finally {
  if (server) await server.close();
}
