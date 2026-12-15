import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";

/** v68 bundle B: exercise the real IndexedDB path of
 *  src/lib/idb-storage.ts — the account's primary store.
 *  jsdom has no IndexedDB, so the only existing coverage
 *  was the "unavailable" fallback (v44). */

type IdbStorage = typeof import("../lib/idb-storage.ts").idbStorage;

let idbStorage: IdbStorage;

beforeEach(async () => {
  vi.resetModules();
  // jsdom has no indexedDB; provide the fake one.
  globalThis.indexedDB = new IDBFactory();
  ({ idbStorage } = await import("../lib/idb-storage.ts"));
});

afterEach(() => {
  vi.resetModules();
  // @ts-expect-error — restore the jsdom default (no IndexedDB).
  delete globalThis.indexedDB;
});

describe("idbStorage with IndexedDB (v68)", () => {
  it("round-trips a value", async () => {
    expect(await idbStorage.set("k1", "v1")).toBe(true);
    expect(await idbStorage.get("k1")).toBe("v1");
  });

  it("returns null for a missing key", async () => {
    expect(await idbStorage.get("nope")).toBeNull();
  });

  it("removes a value", async () => {
    await idbStorage.set("k2", "v2");
    expect(await idbStorage.remove("k2")).toBe(true);
    expect(await idbStorage.get("k2")).toBeNull();
  });

  it("returns null for a stored non-string value", async () => {
    // Seed through the module so the "kv" store exists, then write
    // a number straight into the store, bypassing set().
    await idbStorage.set("seed", "x");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = globalThis.indexedDB.open("tradingninjapro", 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("kv", "readwrite");
      tx.objectStore("kv").put(42, "k3");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    expect(await idbStorage.get("k3")).toBeNull();
    db.close();
  });
});
