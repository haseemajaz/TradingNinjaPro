import { z } from "zod";
import * as engine from "./services/demo/engine.ts";
import { DEMO_CHANNELS, subscribeChannel } from "./services/demo/bus.ts";
import { safeStorage } from "./lib/safe-storage.ts";
import { idbStorage } from "./lib/idb-storage.ts";
import { defaultWorkspace, JOURNAL_SCHEMA, WorkspaceSchema, type JournalEntry, type Workspace } from "./ninja-workspace.ts";
import type { OpenChartsAdapter } from "./adapter/types.ts";

export type Mode = "live" | "demo";
const MAX_BACKUP_BYTES = 4_000_000;
const BackupSchema = z.object({
  format: z.literal("TradingNinjaPro.local.v2"), mode: z.enum(["live", "demo"]), savedAt: z.string().datetime(),
  account: z.unknown(), workspace: WorkspaceSchema, journal: JOURNAL_SCHEMA,
});
/** Bound untrusted backup trees before Zod traverses constrained collections. */
export function preflightBackup(input: unknown): void {
  const pending: { value: unknown; depth: number }[] = [{ value: input, depth: 0 }];
  let visited = 0;
  const seen = new WeakSet<object>();
  while (pending.length) {
    const { value, depth } = pending.pop()!;
    if (++visited > 500_000 || depth > 32) throw new Error("Backup structure is too large or deeply nested.");
    if (typeof value === "string" && value.length > 20_000) throw new Error("Backup text is too large.");
    if (!value || typeof value !== "object") continue;
    if (seen.has(value)) throw new Error("Backup contains repeated or cyclic objects.");
    seen.add(value);
    if (Array.isArray(value)) {
      if (value.length > 10_000 || pending.length + value.length > 500_000) throw new Error("Backup collection is too large.");
      for (const item of value) pending.push({ value: item, depth: depth + 1 });
    } else {
      const keys = Object.keys(value);
      if (keys.length > 100) throw new Error("Backup object has too many fields.");
      for (const key of keys) pending.push({ value: (value as Record<string, unknown>)[key], depth: depth + 1 });
    }
  }
}
export function parseBackup(input: unknown, mode: Mode) {
  preflightBackup(input);
  const backup = BackupSchema.parse(input);
  if (backup.mode !== mode) throw new Error(`This is a ${backup.mode} backup. Switch to that data mode before restoring.`);
  const account = engine.parsePaperSnapshot(backup.account);
  if (backup.journal.some((e) => e.accountId !== account.account.id)) throw new Error("Journal entries belong to another account.");
  return { ...backup, account };
}
export type LocalState = { status: "ready" | "memory-only" | "blocked" | "busy"; message: string; workspace: Workspace; savedAt: string | null };

/**
 * Which stored account record boot should use (v44, Bundle D). The account
 * lives in two stores — IndexedDB (primary; no practical size ceiling) and
 * localStorage (boot mirror / migration source) — and the copies can
 * disagree after a partial write failure. The newest VALID record wins:
 * `savedAtOf` returns the record's savedAt when its envelope is readable,
 * null when it is not. A candidate whose savedAt is readable is still
 * fully validated by parseBackup after the choice, so a corrupt-but-newest
 * record blocks boot (never silently replaced by an older copy), exactly
 * as a corrupt single-store record did before. "blocked" means at least
 * one store held a record and none was readable at all.
 */
export type StoredRecordChoice =
  | { kind: "record"; text: string; source: "indexeddb" | "local" }
  | { kind: "blocked" }
  | { kind: "none" };

/**
 * Backup-export awareness (v49): the app urges regular exports but, until
 * now, recorded none — a user could run for months with no backup and
 * the app would never know or say so. The timestamp lives in a
 * localStorage side-key, deliberately OUTSIDE the account record: no
 * backup-format change, no migration, and restoring an old backup can
 * never rewind it.
 */
export function backupDue(lastExportAt: string | null, savedAt: string | null, now: Date): boolean {
  if (!savedAt) return false; // nothing saved yet — nothing to protect
  if (!lastExportAt) return true;
  const exported = Date.parse(lastExportAt), saved = Date.parse(savedAt);
  if (!Number.isFinite(exported) || !Number.isFinite(saved)) return true;
  return saved > exported && now.getTime() - exported > 30 * 24 * 60 * 60 * 1000;
}

export function backupAgeLabel(lastExportAt: string | null, now: Date): string {
  if (!lastExportAt) return "Never";
  const then = Date.parse(lastExportAt);
  if (!Number.isFinite(then)) return "Unknown";
  const days = Math.floor((now.getTime() - then) / (24 * 60 * 60 * 1000));
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

export function chooseStoredRecord(
  idbText: string | null,
  localText: string | null,
  savedAtOf: (text: string) => string | null,
): StoredRecordChoice {
  const candidates = [
    { source: "indexeddb" as const, text: idbText },
    { source: "local" as const, text: localText },
  ].filter((c): c is { source: "indexeddb" | "local"; text: string } => c.text !== null);
  if (!candidates.length) return { kind: "none" };
  let best: { text: string; source: "indexeddb" | "local"; savedAt: string } | null = null;
  for (const candidate of candidates) {
    const savedAt = savedAtOf(candidate.text);
    if (savedAt && (!best || savedAt > best.savedAt)) best = { ...candidate, savedAt };
  }
  return best ? { kind: "record", text: best.text, source: best.source } : { kind: "blocked" };
}

/** The envelope's savedAt, without validating the account inside it. */
function savedAtOfText(text: string): string | null {
  try {
    const parsed = JSON.parse(text) as { savedAt?: unknown };
    return typeof parsed.savedAt === "string" ? parsed.savedAt : null;
  } catch {
    return null;
  }
}
export type LocalSession = Awaited<ReturnType<typeof initializeSession>>;
let sessionPromise: Promise<LocalSession> | undefined;
export function startLocalSession(mode: Mode): Promise<LocalSession> {
  return sessionPromise ??= initializeSession(mode);
}
function initializeSession(mode: Mode) {
  const key = `tnp-v2-account:${mode}`;
  let workspace = defaultWorkspace();
  let journal: z.infer<typeof JOURNAL_SCHEMA> = [];
  let savedAt: string | null = null;
  // Length of the account record as last restored or saved (v46 F4):
  // the storage gauge reports this — the record's size in its primary
  // store — instead of re-reading the localStorage mirror, which may be
  // stale or absent in exactly the scenario dual-write makes survivable.
  let storedBytes = 0;
  let locked = false;
  let importing = false;
  let flushSeq = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let current: LocalState = { status: "ready", message: "Saved on this browser only", workspace, savedAt };
  const subscribers = new Set<() => void>();
  const update = (patch: Partial<LocalState> = {}) => {
    current = { ...current, workspace, savedAt, ...patch };
    subscribers.forEach((fn) => fn());
  };
  const bundle = () => ({ format: "TradingNinjaPro.local.v2" as const, mode, savedAt: new Date().toISOString(), account: engine.exportPaperSnapshot(), workspace, journal });
  const flush = () => {
    clearTimeout(timer); timer = undefined;
    if (importing || !locked || current.status === "blocked" || current.status === "busy") return;
    try {
      const next = parseBackup(bundle(), mode);
      const text = JSON.stringify(next);
      storedBytes = text.length;
      if (text.length > MAX_BACKUP_BYTES) throw new Error("Local account is too large. Export a backup before resetting financial history.");
      // Dual write (v44, Bundle D): IndexedDB is the primary store, the
      // localStorage copy is the boot mirror. The save counts as durable
      // when EITHER store accepts it — the failure this fixes is the
      // account outgrowing localStorage's quota while IDB has room. Boot
      // reconciles the copies by savedAt, so a stale mirror is harmless.
      const idbWrite = idbStorage.set(key, text);
      const seq = ++flushSeq;
      if (safeStorage.setItem(key, text)) {
        savedAt = next.savedAt; update({ status: "ready", message: "Saved locally · this browser only" });
      } else {
        void idbWrite.then((idbOk) => {
          // A newer flush supersedes this verdict (and a blocked/busy
          // transition owns the message now).
          if (seq !== flushSeq || current.status === "blocked" || current.status === "busy") return;
          if (idbOk) { savedAt = next.savedAt; update({ status: "ready", message: "Saved locally · this browser only" }); }
          else update({ status: "memory-only", message: "Browser storage is unavailable or full. Export a backup now; changes may not survive reload." });
        });
      }
    } catch (error) { update({ status: "memory-only", message: error instanceof Error ? error.message : "Local save failed. Export a backup." }); }
  };
  const schedule = () => { if (!timer) timer = setTimeout(flush, 1000); };
  const api = {
    subscribe: (fn: () => void) => { subscribers.add(fn); return () => { subscribers.delete(fn); }; },
    getState: () => current,
    updateWorkspace: (next: Workspace) => { workspace = WorkspaceSchema.parse(next); update(); flush(); },
    exportBackup: () => JSON.stringify(parseBackup(bundle(), mode), null, 2),
    // Size of the backup currently in browser storage, against the same cap
    // flush() enforces — surfaced in the dashboard so the 4 MB ceiling is
    // visible long before a save starts failing (v39).
    storageUsage: () => {
      // The account blob is what the 4 MB cap governs. Terminal-local data
      // (per-symbol drawings, chart templates — the oc_* keys) shares the
      // browser's overall quota but not that cap; report it separately so
      // no store grows invisibly (v40).
      let otherBytes = 0;
      for (const k of safeStorage.keys()) {
        if (k.startsWith("oc_")) otherBytes += safeStorage.getItem(k)?.length ?? 0;
      }
      return { bytes: storedBytes, otherBytes, limit: MAX_BACKUP_BYTES };
    },
    // The browser's view of this origin's storage (v45 F1): whether it has
    // agreed not to evict the data automatically, and how much the origin
    // uses against its quota. Every field is null when the browser cannot
    // say — the dashboard shows what it can and stays silent otherwise.
    journalEntries: (): JournalEntry[] => [...journal],
    noteBackupExported: () => { safeStorage.setItem(`tnp-v2-backup-exported:${mode}`, new Date().toISOString()); update(); },
    lastBackupExport: (): string | null => safeStorage.getItem(`tnp-v2-backup-exported:${mode}`),
    storageInfo: async (): Promise<{ persisted: boolean | null; usage: number | null; quota: number | null }> => {
      try {
        const storage = navigator.storage;
        if (!storage) return { persisted: null, usage: null, quota: null };
        const [persisted, estimate] = await Promise.all([
          storage.persisted ? storage.persisted().catch(() => null) : Promise.resolve(null),
          storage.estimate ? storage.estimate().catch(() => null) : Promise.resolve(null),
        ]);
        return { persisted, usage: estimate?.usage ?? null, quota: estimate?.quota ?? null };
      } catch { return { persisted: null, usage: null, quota: null }; }
    },
    // A read-only look at the stored account for a tab that does NOT own
    // it (v45 F8 — the busy tab's mirror). Reconciles the two stores
    // exactly like boot, but never writes and never locks. Returns null
    // when there is nothing valid to show — including a record boot
    // itself would block on: the mirror must not dress a corrupt record
    // up as an account.
    peekAccount: async () => {
      const choice = chooseStoredRecord(await idbStorage.get(key), safeStorage.getItem(key), savedAtOfText);
      if (choice.kind !== "record") return null;
      try {
        const data = parseBackup(JSON.parse(choice.text) as unknown, mode);
        return {
          savedAt: data.savedAt,
          balance: data.account.account.balance,
          positions: data.account.positions.map((p) => ({ symbol: p.symbolName, side: p.side, quantity: p.quantity, entryPrice: p.entryPrice, unrealizedPnl: p.unrealizedPnl })),
          orders: data.account.orders.length,
          closed: data.account.closed.length,
          journal: data.journal.length,
          plans: data.workspace.plans.map((p) => ({ name: p.name, asset: p.asset, side: p.side, timeframe: p.timeframe })),
          alerts: data.workspace.alerts.length + data.workspace.indicatorAlerts.length,
        };
      } catch { return null; }
    },
    inspectBackup: (text: string) => {
      if (text.length > MAX_BACKUP_BYTES) throw new Error("Backup exceeds the 4 MB limit.");
      const data = parseBackup(JSON.parse(text) as unknown, mode);
      return { mode: data.mode, savedAt: data.savedAt, balance: data.account.account.balance, positions: data.account.positions.length, orders: data.account.orders.length, closed: data.account.closed.length, journal: data.journal.length, plans: data.workspace.plans.length, reviews: data.workspace.reviews.length, alerts: data.workspace.alerts.length, indicatorAlerts: data.workspace.indicatorAlerts.length };
    },
    importBackup: async (text: string) => {
      if (!locked) throw new Error("Close the other account tab before restoring a backup.");
      if (text.length > MAX_BACKUP_BYTES) throw new Error("Backup exceeds the 4 MB limit.");
      const next = parseBackup(JSON.parse(text) as unknown, mode);
      // Do not let pagehide overwrite the newly imported account with old RAM.
      importing = true; clearTimeout(timer);
      // The restore replaces the account in BOTH stores (v44 fix): a
      // backup's savedAt is its export time — older than the live
      // session's latest flush — so writing only localStorage would lose
      // the boot-time reconciliation to the newer IndexedDB record and
      // the restore would silently not take. Awaited, so the caller's
      // reload cannot race ahead of the IDB write. Durable when either
      // store accepts it, like flush().
      const serialized = JSON.stringify(next);
      storedBytes = serialized.length;
      const localOk = safeStorage.setItem(key, serialized);
      const idbOk = await idbStorage.set(key, serialized);
      if (!localOk && !idbOk) throw new Error("Not enough browser storage. Existing account was not replaced.");
    },
    resetAccount: () => {
      if (!locked) throw new Error("This tab does not own the local account.");
      engine.resetPaperAccount();
      // A reset creates a brand-new account, so it starts on the current
      // (v2) execution model — there is nothing to re-price.
      engine.upgradeExecutionModel();
      update({ status: "ready" }); flush();
    },
    wrapAdapter: (adapter: OpenChartsAdapter): OpenChartsAdapter => ({
      ...adapter,
      name: mode === "live" ? "TradingNinjaPro live paper account" : "TradingNinjaPro historical paper account",
      storage: {
        get: (name) => name === "oc_journal_entries" ? JSON.stringify(journal) : adapter.storage?.get(name) ?? null,
        set: (name, value) => {
          if (name === "oc_journal_entries") {
            const next = JOURNAL_SCHEMA.parse(JSON.parse(value) as unknown);
            if (next.some((e) => e.accountId !== engine.getAccount().id)) throw new Error("Journal account mismatch.");
            journal = next; flush();
          } else return adapter.storage?.set(name, value);
        },
        remove: (name) => {
          if (name === "oc_journal_entries") { journal = []; flush(); }
          else return adapter.storage?.remove(name);
        },
      },
    }),
  };
  const begin = async () => {
    // IndexedDB is read first (it is the primary store), localStorage is
    // the mirror/migration source; chooseStoredRecord reconciles them.
    // idbStorage.get resolves null when IDB is unavailable, which reduces
    // this to exactly the pre-v44 localStorage-only boot.
    const choice = chooseStoredRecord(await idbStorage.get(key), safeStorage.getItem(key), savedAtOfText);
    if (choice.kind === "record") {
      try {
        if (choice.text.length > MAX_BACKUP_BYTES) throw new Error("Stored account exceeds the backup limit.");
        const restored = parseBackup(JSON.parse(choice.text) as unknown, mode);
        storedBytes = choice.text.length;
        engine.restorePaperSnapshot(restored.account);
        workspace = restored.workspace; journal = restored.journal; savedAt = restored.savedAt;
        // Migration: a record that only exists in localStorage is copied
        // into IndexedDB so subsequent boots read the primary store.
        if (choice.source === "local") void idbStorage.set(key, choice.text);
      } catch { update({ status: "blocked", message: "The saved account could not be validated. It has not been overwritten. Restore a valid backup or explicitly reset the account." }); return; }
    } else if (choice.kind === "blocked") {
      update({ status: "blocked", message: "The saved account could not be validated. It has not been overwritten. Restore a valid backup or explicitly reset the account." });
      return;
    } else {
      // No saved account: this is a new account, so it starts on the current
      // (v2) execution model. Restored accounts keep the model they saved.
      engine.upgradeExecutionModel();
    }
    update();
    [DEMO_CHANNELS.account, DEMO_CHANNELS.orders, DEMO_CHANNELS.positions].forEach((c) => subscribeChannel(c, schedule));
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
    flush();
  };
  return new Promise<typeof api>((resolve) => {
    if (!navigator.locks) {
      // Without a cross-tab lock, never promise durable shared account writes.
      update({ status: "memory-only", message: "This browser cannot lock local accounts. Trading is temporary; export backups. Use a current HTTPS browser for automatic saving." });
      resolve(api); return;
    }
    void navigator.locks.request(`TradingNinjaPro:${mode}`, { ifAvailable: true }, async (lock) => {
      if (!lock) { update({ status: "busy", message: "This practice account is open in another tab. Close that tab and reload here to avoid overwriting trades." }); resolve(api); return; }
      // begin() completes before the session is handed out: consumers may
      // trade (and therefore flush) as soon as startLocalSession resolves,
      // and a flush must never race ahead of the restore.
      locked = true; await begin();
      // v45 (F1): ask the browser to exempt this origin's storage from
      // automatic eviction. IndexedDB is the account's home now, and
      // browsers may clear non-persisted site data without asking (Safari
      // ITP after days away; Chrome under storage pressure). Best-effort:
      // the browser decides, and the request never blocks the session.
      try { const request = navigator.storage?.persist?.(); if (request) void request.catch(() => undefined); } catch { /* unsupported */ }
      resolve(api);
      // The browser releases the lock on navigation/tab close. One writer per mode.
      await new Promise<void>(() => {});
    }).catch(() => { update({ status: "memory-only", message: "Local account locking failed. This session is temporary; export a backup before leaving." }); resolve(api); });
  });
}
