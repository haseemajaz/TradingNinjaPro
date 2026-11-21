import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * v41 (visual bundle F7): the terminal's pages and components style from the
 * design tokens (tokens.css / @theme), not raw Tailwind palette classes.
 * Before v41 the mobile trading panel ran a private slate + violet theme,
 * the news overlay hand-rolled both themes with hex ternaries, and the
 * replay UI used raw orange. These tests pin the conversion so a palette
 * class cannot quietly creep back.
 *
 * One deliberate exception: `text-yellow-400` star icons (watchlist
 * favourites, journal ratings) — star gold is pictorial, not theme.
 */

const here = dirname(fileURLToPath(import.meta.url));
const readSrc = (rel: string) => readFileSync(join(here, "..", rel), "utf8");

const PALETTE_CLASS =
  /\b(?:bg|text|border|ring|accent)-(?:slate|gray|zinc|neutral|violet|purple|orange|red|emerald|amber|yellow|green|blue|sky|cyan|teal|indigo|rose|pink|lime|fuchsia)-\d+/g;

const CONVERTED_FILES = [
  "components/MobileTradingPanel.tsx",
  "pages/trading/NewsOverlay.tsx",
  "pages/trading/ReplayHUD.tsx",
  "pages/trading/ReplayScrubber.tsx",
  "pages/trading/ChartContextMenu.tsx",
  "pages/trading/ChartTemplatesMenu.tsx",
  "pages/trading/MarketClosedBanner.tsx",
  "pages/trading/OrderPanel.tsx",
  "components/TradingPowerFeatures.tsx",
];

describe("v41 visual bundle (F7 tokens)", () => {
  it("converted files contain no raw palette classes at all", () => {
    for (const file of CONVERTED_FILES) {
      expect(readSrc(file).match(PALETTE_CLASS) ?? [], file).toEqual([]);
    }
  });

  it("no raw palette classes anywhere in pages/components except star gold", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(join(here, "..", dir), { withFileTypes: true })) {
        const rel = `${dir}/${entry.name}`;
        if (entry.isDirectory()) walk(rel);
        else if (entry.name.endsWith(".tsx")) {
          for (const m of readSrc(rel).match(PALETTE_CLASS) ?? []) {
            if (m !== "text-yellow-400") offenders.push(`${rel}: ${m}`);
          }
        }
      }
    };
    walk("pages");
    walk("components");
    expect(offenders).toEqual([]);
  });

  it("the mobile panel speaks tokens: accent selection, buy/sell actions", () => {
    const panel = readSrc("components/MobileTradingPanel.tsx");
    expect(panel).toContain("bg-accent text-primary-foreground");
    expect(panel).toContain("bg-sell hover:bg-sell/90");
    expect(panel).toContain("bg-buy hover:bg-buy/90");
    expect(panel).toContain("bg-card");
    expect(panel).toContain("text-muted-foreground");
  });

  it("the news overlay no longer hand-rolls themes (isDark prop removed)", () => {
    const overlay = readSrc("pages/trading/NewsOverlay.tsx");
    expect(overlay).not.toContain("isDark");
    expect(overlay).toContain('"bg-card border-border"');
    expect(overlay).toContain("accent-accent");
    const chartPanel = readSrc("pages/trading/ChartPanel.tsx");
    expect(chartPanel).not.toContain("isDark={isDark}\n        pipDigits");
  });

  it("the replay UI uses the warning token for its mode colour", () => {
    expect(readSrc("pages/trading/ReplayHUD.tsx")).toContain("bg-warning/10 border border-warning/30");
    expect(readSrc("pages/trading/ReplayScrubber.tsx")).toContain("bg-warning");
  });
});
