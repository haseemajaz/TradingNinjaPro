import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const readProject = (rel: string) => readFileSync(join(root, rel), "utf8");
const readSrc = (rel: string) => readFileSync(join(root, "src", rel), "utf8");

describe("v39 platform majors", () => {
  it("runs on Vite 8, Tailwind 4, ESLint 10 and Vitest 5", () => {
    const pkg = JSON.parse(readProject("package.json")) as { devDependencies: Record<string, string> };
    expect(pkg.devDependencies.vite).toMatch(/\^8\./);
    expect(pkg.devDependencies.tailwindcss).toMatch(/\^4\./);
    expect(pkg.devDependencies.eslint).toMatch(/\^10\./);
    expect(pkg.devDependencies.vitest).toMatch(/\^5\./);
    expect(pkg.devDependencies["@tailwindcss/postcss"]).toMatch(/\^4\./);
  });

  it("Tailwind is configured in CSS (v4), not a JS config", () => {
    expect(existsSync(join(root, "tailwind.config.js"))).toBe(false);
    const css = readSrc("styles/global.css");
    expect(css).toContain('@import "tailwindcss" source(none);');
    expect(css).toContain("@theme inline");
    expect(css).toContain("@custom-variant dark");
    // Content sources stay pinned to the v3 set so library CSS does not grow
    // by scanning examples/tests.
    expect(css).toContain('@source "../**/*.{ts,tsx}"');
    expect(readProject("postcss.config.js")).toContain("@tailwindcss/postcss");
  });
});

describe("v39 dashboard + persistence", () => {
  it("the dashboard snapshot is event-driven, not polled every 1.5s", () => {
    const dash = readSrc("NinjaDashboard.tsx");
    expect(dash).not.toContain("}, 1500)");
    expect(dash).toContain("subscribeChannel(ch, onEvent)");
    expect(dash).toContain("DEMO_CHANNELS.account");
    expect(dash).toContain("30_000");
    expect(dash).toContain("visibilitychange");
  });

  it("the session exposes storage usage and the dashboard shows it", () => {
    expect(readSrc("ninja-session.ts")).toContain("storageUsage");
    expect(readSrc("NinjaDashboard.tsx")).toContain("session.storageUsage()");
    expect(readSrc("NinjaDashboard.tsx")).toContain("local limit");
  });
});
