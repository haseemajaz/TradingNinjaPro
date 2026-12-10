import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const read = (...parts: string[]) => readFileSync(join(here, ...parts), "utf8");

/**
 * v53 bundle B: light-theme semantic colours measured under WCAG AA
 * (buy 3.15, warning 3.50, sell 4.03 on white; white on the light
 * primary teal 2.81). The values were darkened hue-held until they
 * cleared 4.5; this guard computes the ratios from the token files so
 * no future palette edit can silently drop a pairing under AA.
 */

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(n >> 16 & 255) + 0.7152 * f(n >> 8 & 255) + 0.0722 * f(n & 255);
}

function ratio(a: string, b: string): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100, lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const t = (v: number) => Math.round(v * 255).toString(16).padStart(2, "0");
  return `#${t(f(0))}${t(f(8))}${t(f(4))}`;
}

/** All values of a --tnp-* hex token in tokens.css, dark block first. */
function tokenHexes(css: string, name: string): string[] {
  return [...css.matchAll(new RegExp(`--tnp-${name}:\\s*(#[0-9a-fA-F]{6});`, "g"))].map((m) => m[1]!);
}

/** All values of an HSL-channel token in global.css, dark block first. */
function channelHexes(css: string, name: string): string[] {
  return [...css.matchAll(new RegExp(`--${name}:\\s*([0-9.]+) ([0-9.]+)% ([0-9.]+)%;`, "g"))]
    .map((m) => hslToHex(Number(m[1]), Number(m[2]), Number(m[3])));
}

const AA = 4.5;

describe("v53 bundle B: semantic text colours clear WCAG AA", () => {
  const tokens = read("..", "styles", "tokens.css");
  const global = read("..", "styles", "global.css");

  it("light buy/sell/warning (shell tokens) clear AA on white and shell bg", () => {
    for (const name of ["buy", "sell", "warning"]) {
      const light = tokenHexes(tokens, name).at(-1)!;
      expect(ratio(light, "#ffffff"), `${name} on white`).toBeGreaterThanOrEqual(AA);
      expect(ratio(light, "#f7f8fa"), `${name} on shell bg`).toBeGreaterThanOrEqual(AA);
    }
  });

  it("light buy/sell/success/warning (terminal channels) clear AA on white and shell bg", () => {
    for (const name of ["buy", "sell", "success", "warning"]) {
      const light = channelHexes(global, name).at(-1)!;
      expect(ratio(light, "#ffffff"), `${name} on white`).toBeGreaterThanOrEqual(AA);
      expect(ratio(light, "#f7f8fa"), `${name} on shell bg`).toBeGreaterThanOrEqual(AA);
    }
  });

  it("white labels on the light primary/accent teal clear AA", () => {
    for (const name of ["primary", "accent"]) {
      const light = channelHexes(global, name).at(-1)!;
      expect(ratio("#ffffff", light), `white on ${name}`).toBeGreaterThanOrEqual(AA);
    }
  });

  it("dark buy/sell/warning stay above AA on the dark panel", () => {
    for (const name of ["buy", "sell", "warning"]) {
      const dark = tokenHexes(tokens, name)[0]!;
      expect(ratio(dark, "#121a25"), `dark ${name} on panel`).toBeGreaterThanOrEqual(AA);
    }
  });
});
