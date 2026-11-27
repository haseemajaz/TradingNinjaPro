import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const read = (...parts: string[]) => readFileSync(join(here, ...parts), "utf8");

function tsxFiles(dir: string): string[] {
  // The project's node test shims type readdirSync as string[] only, so
  // the census walks the known component directories flat.
  return readdirSync(join(here, dir)).filter((n) => n.endsWith(".tsx")).map((n) => join(dir, n));
}

describe("v50 bundle B: up/down token adoption", () => {
  it("no chart-surface file hard-codes the buy/sell hexes anymore", () => {
    const offenders = [...tsxFiles("../pages/trading"), ...tsxFiles("../components"), ...tsxFiles("../components/trading-dialogs")]
      .filter((f) => /-\[#0ecb81\]|-\[#f6465d\]/.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it("the theme maps the shell market tokens to utilities", () => {
    const css = read("..", "styles", "global.css");
    expect(css).toContain("--color-tnp-buy: var(--tnp-buy);");
    expect(css).toContain("--color-tnp-sell: var(--tnp-sell);");
  });
});
