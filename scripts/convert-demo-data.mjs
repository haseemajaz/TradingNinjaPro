/** One-time conversion of the bundled series to the columnar format (v40).
 *  Re-runnable: files already in columnar form are detected and skipped. */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { encodeColumnar } from "./lib-columnar.mjs";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "services", "demo", "data");
let converted = 0, skipped = 0, before = 0, after = 0;
for (const name of await readdir(dir)) {
  if (!/_(1m|5m|15m|30m|1h|4h|1d|1w)\.json$/.test(name)) continue;
  const file = join(dir, name);
  const text = await readFile(file, "utf8");
  const data = JSON.parse(text);
  if (!Array.isArray(data)) { skipped++; continue; }
  const out = JSON.stringify(encodeColumnar(data));
  before += text.length; after += out.length;
  await writeFile(file, out);
  converted++;
}
console.log(`converted ${converted}, skipped ${skipped}: ${before} -> ${after} chars (${(100 - (after / before) * 100).toFixed(1)}% smaller)`);
