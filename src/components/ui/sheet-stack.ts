/**
 * The open sheets, shared by the toast (which renders inside the topmost dialog) and the
 * address hooks (which must not add a history entry on top of a sheet's own entry).
 */
const dialogs: HTMLDialogElement[] = [];
const listeners = new Set<() => void>();
const waiting: (() => void)[] = [];
let historySheets = 0;
let popping = false;

const changed = () => listeners.forEach((listener) => listener());

export const subscribeDialogs = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const topDialog = () => dialogs[dialogs.length - 1] ?? null;

export function addDialog(dialog: HTMLDialogElement) {
  dialogs.push(dialog);
  changed();
  return () => {
    const at = dialogs.indexOf(dialog);
    if (at >= 0) dialogs.splice(at, 1);
    changed();
  };
}

/** The ids of the sheets that own the current history entry, outermost first. */
export const sheetEntries = (): string[] => (window.history.state as { sheets?: string[] } | null)?.sheets ?? [];

export function countHistorySheet(step: 1 | -1) {
  historySheets += step;
}

/** Removes the top sheet's entry. history.back() is asynchronous, so the entry still counts until popstate. */
export function popSheetEntry() {
  popping = true;
  window.history.back();
}

/** Entries whose sheet is gone without removing them: each is stepped over once it is on top. */
const orphans = new Set<string>();
function prune() {
  const top = sheetEntries().at(-1);
  if (!popping && top && orphans.has(top)) popSheetEntry();
}

/** For a sheet that unmounted without close(). Its entry may be under a newer sheet for now. */
export function dropSheetEntry(id: string) {
  if (!sheetEntries().includes(id)) return;
  orphans.add(id);
  prune();
}

/** Steps back through entries and runs `then` on arrival, before anything else that is waiting. */
export function goBackThen(entries: number, then?: () => void) {
  if (then) waiting.unshift(then);
  popping = true;
  window.history.go(-entries);
}

/** True while a sheet's history entry is on top: pushing now would be undone by the sheet closing. */
export function sheetOnTop() {
  return typeof window !== "undefined" && (historySheets > 0 || popping) && sheetEntries().length > 0;
}

const blocked = () => popping || sheetOnTop();

/** Runs an address change once no sheet entry is on top and no step back is under way. */
export function afterSheets(change: () => void) {
  if (waiting.length > 0 || blocked()) waiting.push(change);
  else change();
}

/** A screen with unsaved changes, asked about the browser's Back. True: it has kept itself on screen. */
let backGuard: (() => boolean) | null = null;
export function setBackGuard(guard: () => boolean) {
  backGuard = guard;
  return () => {
    if (backGuard === guard) backGuard = null;
  };
}

if (typeof window !== "undefined") {
  // Added as the app loads and in the capture phase, so it is asked before anything can redraw the
  // screen for the new address. Steps back made from here (`popping`) are not the reader's.
  window.addEventListener("popstate", (e) => {
    if (e.isTrusted && !popping && backGuard?.()) e.stopImmediatePropagation();
  }, true);
  window.addEventListener("popstate", () => {
    popping = false;
    prune();
    // After every other popstate listener, so they read the address before anything new is pushed.
    setTimeout(() => {
      // One at a time: a change may itself step back, and the rest then waits for that too.
      while (waiting.length > 0 && !blocked()) waiting.shift()!();
    });
  });
}
