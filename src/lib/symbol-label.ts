/** Display aliases only; trading and storage retain their legacy internal IDs. */
export function nativePairLabel(symbol: string): string {
  return ["BTCUSD", "ETHUSD", "SOLUSD", "BNBUSD", "XRPUSD", "ADAUSD"].includes(symbol) ? symbol.replace(/USD$/, "/USDT") : symbol;
}
