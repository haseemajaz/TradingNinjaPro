import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const readProject = (rel: string) => readFileSync(join(here, "..", "..", rel), "utf8");

function cspFromHeaders(text: string): string {
  const line = text.split("\n").find((l) => l.includes("Content-Security-Policy-Report-Only:"));
  return line!.split("Content-Security-Policy-Report-Only:")[1]!.trim();
}
function cspFromHtaccess(text: string): string {
  const match = text.match(/Header set Content-Security-Policy-Report-Only "([^"]+)"/);
  return match![1]!;
}

describe("v37 security headers", () => {
  const headers = readProject("public/_headers");
  const htaccess = readProject("public/htaccess.txt");
  const csp = cspFromHeaders(headers);

  it("ships one identical CSP in both header formats, report-only for now", () => {
    expect(cspFromHtaccess(htaccess)).toBe(csp);
    expect(headers).not.toMatch(/^\s*Content-Security-Policy:/m);
    expect(htaccess).not.toContain('Header set Content-Security-Policy "');
  });

  it("the CSP covers exactly the app's external surface and locks the rest down", () => {
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("connect-src 'self' https://api.binance.com https://data-api.binance.vision wss://stream.binance.com wss://data-stream.binance.vision");
    expect(csp).toContain("script-src 'self' https://s3.tradingview.com");
    expect(csp).toContain("frame-src https://www.tradingview.com https://s3.tradingview.com");
    expect(csp).toContain("font-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("*");
  });

  it("the always-on headers are present in both files", () => {
    for (const text of [headers, htaccess]) {
      expect(text).toContain("nosniff");
      expect(text).toContain("strict-origin-when-cross-origin");
      expect(text).toContain("Permissions-Policy");
      expect(text).toContain("DENY");
    }
  });
});

describe("v37 PWA honesty", () => {
  it("a real service worker ships and is registered in production only", () => {
    const sw = readProject("public/sw.js");
    expect(sw).toContain("request.mode === \"navigate\"");
    expect(sw).toContain("/assets/");
    const main = readProject("src/main.tsx");
    expect(main).toContain("import.meta.env.PROD");
    expect(main).toContain("navigator.serviceWorker.register(\"./sw.js\")");
  });

  it("theme colours match the design tokens in index.html and the manifest", () => {
    const tokens = readProject("src/styles/tokens.css");
    expect(tokens).toContain("--tnp-bg: #0c1119");
    expect(tokens).toContain("--tnp-bg: #f7f8fa");
    const html = readProject("index.html");
    expect(html).toContain('media="(prefers-color-scheme: dark)" content="#0c1119"');
    expect(html).toContain('media="(prefers-color-scheme: light)" content="#f7f8fa"');
    expect(html).not.toContain("#0a0a0a");
    const manifest = JSON.parse(readProject("public/manifest.json")) as { theme_color: string; background_color: string };
    expect(manifest.theme_color).toBe("#0c1119");
    expect(manifest.background_color).toBe("#0c1119");
  });
});

describe("v37 verification plumbing", () => {
  it("Node is pinned to 22 in .nvmrc and both workflows", () => {
    expect(readProject(".nvmrc").trim()).toBe("22");
    expect(readProject(".github/workflows/ci.yml")).toContain("node-version: 22");
    expect(readProject(".github/workflows/deploy-demo.yml")).toContain("node-version: 22");
  });

  it("CI gates on dependency audit and coverage thresholds", () => {
    const ci = readProject(".github/workflows/ci.yml");
    expect(ci).toContain("npm audit --audit-level=high");
    expect(ci).toContain("npm run test:coverage");
    const vitest = readProject("vitest.config.ts");
    expect(vitest).toContain("thresholds");
    expect(vitest).toContain("src/services/demo/engine.ts");
  });
});
