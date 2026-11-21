/**
 * Minimal Node built-in declarations for test files that read source
 * fixtures from disk. The app itself is browser-only and deliberately does
 * not depend on @types/node; Vitest runs the tests in Node, so these three
 * modules are declared with just the surface the tests use.
 */
declare module "node:fs" {
  export function readFileSync(path: string, encoding: "utf8"): string;
  export function existsSync(path: string): boolean;
  export function readdirSync(path: string): string[];
  export function statSync(path: string): { isDirectory(): boolean };
}

declare module "node:path" {
  export function dirname(path: string): string;
  export function join(...parts: string[]): string;
}

declare module "node:url" {
  export function fileURLToPath(url: string | URL): string;
}
