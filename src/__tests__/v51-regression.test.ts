import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const read = (...parts: string[]) => readFileSync(join(here, ...parts), "utf8");

/** Hex → "H S% L%" with the standard rounding, matching the CSS channels. */
function hexToHslChannels(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

function channels(css: string, name: string): string[] {
  return [...css.matchAll(new RegExp(`--${name}:\\s*([0-9]+ [0-9]+% [0-9]+%);`, "g"))].map((m) => m[1]!);
}

describe("v51 bundle B: one buy/sell palette", () => {
  it("--buy/--sell channels equal the canonical palette conversions in both themes", () => {
    const css = read("..", "styles", "global.css");
    // Dark first, light second (file order: the :root dark block precedes
    // the light override block).
    expect(channels(css, "buy")).toEqual([hexToHslChannels("#0ecb81"), hexToHslChannels("#0da668")]);
    expect(channels(css, "sell")).toEqual([hexToHslChannels("#f6465d"), hexToHslChannels("#ed354b")]);
  });

  it("the dead .pnl-* legacy classes are gone", () => {
    const css = read("..", "styles", "global.css");
    expect(css).not.toMatch(/\.pnl-(positive|negative|zero)\s*\{/);
  });
});
