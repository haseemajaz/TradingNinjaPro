import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";

/** v69 bundle B: the failure paths of src/lib/idb-storage.ts that
 *  v68 deliberately left — open error, open timeout (+ the settled
 *  guard), and the version-change close. The module always opens
 *  version 1, so onblocked and the onupgradeneeded store-exists side
 *  are unreachable through it and stay untested, stated openly. */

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

describe("idbStorage failure paths (v69)", () => {
  it("returns null when the open errors (database at a higher version)", async () => {
    // Create the database at version 2 directly; the module always
    // opens version 1, so its open fails with a VersionError.
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = globalThis.indexedDB.open("tradingninjapro", 2);
      req.onupgradeneeded = () => {
        req.result.createObjectStore("kv");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    expect(await idbStorage.get("k1")).toBeNull();
    // A second call retries the open (dbPromise was reset on the
    // null done) rather than returning a cached failure.
    expect(await idbStorage.get("k1")).toBeNull();
  });

  it("resolves null on the open timeout and ignores a late success", async () => {
    const request: Record<string, unknown> = {};
    const hanging = {
      open: () => request,
    };
    // @ts-expect-error — a stubbed factory whose open never settles.
    globalThis.indexedDB = hanging;
    vi.resetModules();
    ({ idbStorage } = await import("../lib/idb-storage.ts"));
    const pending = idbStorage.get("k1");
    const result = await pending;
    expect(result).toBeNull();
    // Fire onsuccess after the timeout: the settled guard must make
    // it a no-op, not a second resolution (nothing to observe
    // directly — the assertion is that the call above already
    // resolved null and this does not throw or hang).
    const onsuccess = request.onsuccess as (() => void) | undefined;
    expect(onsuccess).toBeTypeOf("function");
    request.result = {};
    onsuccess?.();
  }, 10_000);

  it("closes on versionchange so a higher-version open can proceed", async () => {
    await idbStorage.set("k1", "v1");
    // Opening version 2 can only succeed if the module's connection
    // closed on versionchange (otherwise the upgrade stays blocked).
    const upgraded = await new Promise<boolean>((resolve) => {
      const req = globalThis.indexedDB.open("tradingninjapro", 2);
      req.onsuccess = () => {
        req.result.close();
        resolve(true);
      };
      req.onerror = () => resolve(false);
      req.onblocked = () => resolve(false);
    });
    expect(upgraded).toBe(true);
    // The module's next call re-opens at version 1 against a
    // version-2 database, so it errors and resolves null.
    expect(await idbStorage.get("k1")).toBeNull();
  });
});
