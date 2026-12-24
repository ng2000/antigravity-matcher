"use client";

import { createContext, useCallback, useContext, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Check, CircleAlert, Loader2, X } from "lucide-react";
import { addDialog, afterSheets, countHistorySheet, popSheetEntry, sheetEntries, sheetOnTop, subscribeDialogs, topDialog } from "./sheet-stack";

export { sheetOnTop };
export * from "./forms";

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return <Loader2 className={`${className} animate-spin`} aria-hidden="true" />;
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "quiet";
  busy?: boolean;
};

// Written out in full so Tailwind keeps every variant in the production stylesheet.
const VARIANTS = { primary: "btn-primary", secondary: "btn-secondary", danger: "btn-danger", quiet: "btn-quiet" };

export function Button({ variant = "primary", busy = false, className = "", children, disabled, type = "button", ...rest }: ButtonProps) {
  return (
    <button type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={`${VARIANTS[variant]} ${className}`} {...rest}>
      {busy && <Spinner />}
      {children}
    </button>
  );
}

/** "Contact Sutra" inside a message becomes a link to the contact page. */
export function withContactLink(message: string): React.ReactNode {
  const [before, ...rest] = message.split("Contact Sutra");
  if (rest.length === 0) return message;
  return <>{before}<a href="/contact" className="underline underline-offset-4">Contact Sutra</a>{rest.join("Contact Sutra")}</>;
}

/** Form error that brings itself into view, since forms often scroll. */
export function FormError({ message, className = "" }: { message: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message) ref.current?.scrollIntoView({ block: "nearest" });
  }, [message]);
  if (!message) return null;
  return <p ref={ref} role="alert" className={`rounded-xl bg-rose-50 px-4 py-3 text-[15px] text-rose-700 ${className}`}>{withContactLink(message)}</p>;
}

/** `close` removes the sheet's history entry first; `then` runs once that is done. */
export interface SheetHandle {
  close: (then?: () => void) => void;
  /** Closes like the close button: asks first when something typed would be lost. */
  requestClose: () => void;
}

const SheetContext = createContext<SheetHandle | null>(null);
export const useSheet = () => useContext(SheetContext);

/** A Cancel button for a sheet's footer: it asks before throwing typed text away, as Escape does. */
export function SheetCancel({ children }: { children: React.ReactNode }) {
  const sheet = useSheet();
  return <Button variant="secondary" onClick={() => sheet?.requestClose()}>{children}</Button>;
}

function focusPageHeading() {
  const heading = document.querySelector<HTMLElement>("main h1") ?? document.querySelector<HTMLElement>("h1");
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

/** Modal surface on the native dialog: focus trap, Escape and top layer come from the browser. */
export function Sheet({
  title,
  onClose,
  children,
  footer,
  size = "md",
  hideHeader = false,
  full = false,
  dirty = false,
  history = false,
  onClosed,
  ref,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  hideHeader?: boolean;
  /** Takes the full height even when the content is short. */
  full?: boolean;
  /** Something typed here is not saved yet: ask before closing. */
  dirty?: boolean;
  /** Adds a history entry while open, so the phone's Back button closes the sheet. */
  history?: boolean;
  /** Runs after the sheet has closed and its history entry is gone: put follow-on navigation here. */
  onClosed?: () => void;
  ref?: React.Ref<SheetHandle>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const entryId = useId();
  const pressedBackdrop = useRef(false);
  const mounted = useRef(false);
  const closing = useRef(false);
  const [asking, setAsking] = useState(false);
  const latest = useRef({ onClose, onClosed, dirty });
  latest.current = { onClose, onClosed, dirty };

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement as HTMLElement | null;
    mounted.current = true;
    if (!dialog.open) dialog.showModal();
    const remove = addDialog(dialog);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      mounted.current = false;
      document.body.style.overflow = previous;
      // Closing while still in the document lets the browser return focus to the opener.
      dialog.close();
      remove();
      setTimeout(() => {
        if (topDialog() || (document.activeElement && document.activeElement !== document.body)) return;
        if (opener && opener !== document.body && opener.isConnected) opener.focus();
        else focusPageHeading();
      });
    };
  }, []);

  useEffect(() => {
    if (!history) return;
    const push = () => window.history.pushState({ ...window.history.state, sheets: [...sheetEntries(), entryId] }, "");
    if (!sheetEntries().includes(entryId)) push();
    countHistorySheet(1);
    const onPop = () => {
      if (closing.current || sheetEntries().includes(entryId)) return;
      // The Back button: keep the sheet (and its entry) when typed text would be lost.
      if (latest.current.dirty) {
        push();
        setAsking(true);
        return;
      }
      closing.current = true;
      latest.current.onClose();
      latest.current.onClosed?.();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      countHistorySheet(-1);
      // Closed by its parent without close(): take the entry away, unless it is mounting again.
      setTimeout(() => {
        const entries = sheetEntries();
        if (!mounted.current && entries[entries.length - 1] === entryId) popSheetEntry();
      });
    };
  }, [history, entryId]);

  const close = useCallback(
    (then?: () => void) => {
      if (closing.current) return;
      const done = () => {
        latest.current.onClose();
        latest.current.onClosed?.();
        then?.();
      };
      const entries = sheetEntries();
      if (history && entries[entries.length - 1] === entryId) {
        closing.current = true;
        window.addEventListener("popstate", done, { once: true });
        popSheetEntry();
      } else done();
    },
    [history, entryId]
  );
  const requestClose = useCallback(() => {
    if (latest.current.dirty) setAsking(true);
    else close();
  }, [close]);
  const [handle] = useState<SheetHandle>(() => ({ close, requestClose }));
  useImperativeHandle(ref, () => handle, [handle]);

  const width = { sm: "sm:max-w-md", md: "sm:max-w-xl", lg: "sm:max-w-3xl", xl: "sm:max-w-5xl" }[size];
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        // Handled here because the browser closes a dialog on a second Escape whatever we answer.
        if (e.key !== "Escape" || e.defaultPrevented || (e.target as HTMLElement).closest("dialog") !== e.currentTarget) return;
        e.preventDefault();
        requestClose();
      }}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        requestClose();
      }}
      onClose={(e) => {
        // The browser closed it anyway (a repeated back gesture).
        if (e.target !== e.currentTarget || !mounted.current || e.currentTarget.open) return;
        if (latest.current.dirty) {
          e.currentTarget.showModal();
          setAsking(true);
        } else close();
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedBackdrop.current) requestClose();
      }}
      className={`sheet m-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-hidden rounded-t-3xl bg-surface p-0 text-stone-900 shadow-lift sm:m-auto sm:rounded-3xl ${width}`}
    >
      <SheetContext.Provider value={handle}>
        <div className={`flex max-h-[94dvh] flex-col ${full ? "h-[94dvh]" : ""}`}>
          <div className={hideHeader ? "sr-only" : "no-print flex items-center justify-between gap-3 border-b border-stone-200 py-2.5 pl-5 pr-3"}>
            <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
            {!hideHeader && (
              <button type="button" onClick={requestClose} className="icon-btn" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
          {footer && (
            <div className="no-print border-t border-stone-200 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>
          )}
        </div>
      </SheetContext.Provider>
      {asking && (
        <Sheet title="Discard what you entered?" size="sm" onClose={() => setAsking(false)}>
          <div className="flex justify-end gap-2 p-5">
            <Button variant="secondary" onClick={() => setAsking(false)}>Keep editing</Button>
            <Button variant="danger" onClick={() => { setAsking(false); close(); }}>Discard</Button>
          </div>
        </Sheet>
      )}
    </dialog>
  );
}

type ToastAction = { label: string; run: () => void };
type Show = ((message: string, action?: ToastAction) => void) & { error: (message: string) => void };
const ToastContext = createContext<Show>(Object.assign(() => {}, { error: () => {} }));
export const useToast = () => useContext(ToastContext);

type Toast = { text: string; action?: ToastAction; error?: boolean };

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [ready, setReady] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clock = useRef({ left: 0, since: 0 });
  const dialog = useSyncExternalStore(subscribeDialogs, topDialog, () => null);
  useEffect(() => setReady(true), []);

  const run = useCallback((ms: number) => {
    clearTimeout(timer.current);
    clock.current = { left: ms, since: ms > 0 ? Date.now() : 0 };
    if (ms > 0) timer.current = setTimeout(() => setToast(null), ms);
  }, []);
  const [show] = useState<Show>(() => {
    const put = (next: Toast) => {
      setToast(next);
      // Errors stay until the member closes them.
      run(next.error ? 0 : next.action ? 10000 : 4500);
    };
    return Object.assign((text: string, action?: ToastAction) => put({ text, action }), { error: (text: string) => put({ text, error: true }) });
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  const pause = () => {
    if (!clock.current.since) return;
    clearTimeout(timer.current);
    clock.current = { left: Math.max(0, clock.current.left - (Date.now() - clock.current.since)), since: 0 };
  };
  const resume = () => {
    if (!clock.current.since && clock.current.left > 0) run(Math.max(clock.current.left, 1500));
  };
  const dismiss = () => {
    run(0);
    setToast(null);
  };

  // The box moves into the topmost dialog, the only place a screen reader can reach while one is open.
  useEffect(() => {
    const el = ref.current;
    // A dialog that has just been removed takes the box with it; the next render moves it.
    if (!el?.isConnected || typeof el.showPopover !== "function") return;
    if (el.matches(":popover-open")) el.hidePopover();
    if (toast) el.showPopover();
  }, [toast, dialog, ready]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {ready &&
        createPortal(
          <div
            ref={ref}
            popover="manual"
            role={toast?.error ? "alert" : "status"}
            onPointerEnter={pause}
            onPointerLeave={resume}
            onFocus={pause}
            onBlur={resume}
            onClick={(e) => e.stopPropagation()}
            className="toast fixed inset-x-4 bottom-auto top-[calc(env(safe-area-inset-top)+4.25rem)] m-0 mx-auto h-fit w-fit max-w-[calc(100vw-2rem)] rounded-xl border-0 bg-plum px-4 py-3 text-sm font-medium text-white shadow-lift lg:bottom-8 lg:top-auto"
          >
            {toast && (
              <span className="flex items-center gap-4">
                <span>{withContactLink(toast.text)}</span>
                {toast.action && (
                  <button type="button" className="-my-1 min-h-[36px] shrink-0 rounded-lg px-2 font-semibold text-marigold-soft underline underline-offset-4" onClick={() => { const action = toast.action; dismiss(); action?.run(); }}>
                    {toast.action.label}
                  </button>
                )}
                {toast.error && (
                  <button type="button" className="-my-1 min-h-[36px] shrink-0 rounded-lg px-2 font-semibold text-marigold-soft underline underline-offset-4" onClick={dismiss}>Close</button>
                )}
              </span>
            )}
          </div>,
          dialog ?? document.body
        )}
    </ToastContext.Provider>
  );
}

/** What a control needs to be tied to its hint and error message. */
export interface FieldAria {
  "aria-invalid"?: true;
  "aria-describedby"?: string;
}

/** The hint and error lines under a control, with the ids that point the control at them. */
export function useFieldMessages(hint?: string, error?: string) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : "";
  const errorId = error ? `${id}-error` : "";
  const aria: FieldAria = { "aria-invalid": error ? true : undefined, "aria-describedby": `${hintId} ${errorId}`.trim() || undefined };
  const messages = (
    <>
      {hint && <p id={hintId} className="mt-1.5 text-xs text-stone-500">{hint}</p>}
      {error && (
        <p id={errorId} className="mt-1.5 flex items-start gap-1.5 text-sm text-rose-700">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </>
  );
  return { id, aria, messages };
}

export function Field({
  label,
  hint,
  error,
  className = "",
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  children: (id: string, aria: FieldAria) => React.ReactNode;
}) {
  const { id, aria, messages } = useFieldMessages(hint, error);
  return (
    <div className={className}>
      <label className="label" htmlFor={id}>{label}</label>
      {children(id, aria)}
      {messages}
    </div>
  );
}

export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder,
  hint,
  error,
  required,
  className,
}: {
  label: string;
  value: string;
  options: readonly (string | { value: string; label: string })[];
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
}) {
  const items = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  // Keep values entered elsewhere (e.g. by an admin) selectable.
  if (value && !items.some((o) => o.value === value)) items.unshift({ value, label: value });
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(id, aria) => (
        <select id={id} {...aria} className="input" value={value} required={required} onChange={(e) => onChange(e.target.value)}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {items.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function TextField({
  label,
  hint,
  error,
  className,
  onChange,
  ...rest
}: { label: string; hint?: string; error?: string; onChange: (value: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange">) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(id, aria) => <input id={id} {...aria} className="input" onChange={(e) => onChange(e.target.value)} {...rest} />}
    </Field>
  );
}

/**
 * One tab stop for a row of buttons, with the arrow keys moving between them.
 * `selected` is where Tab lands until the arrows have moved.
 */
export function useRovingFocus(count: number, selected: number, onMove?: (index: number) => void) {
  const [moved, setMoved] = useState<number | null>(null);
  const stop = moved !== null && moved < count ? moved : Math.max(0, selected);
  return (index: number) => ({
    tabIndex: index === stop ? 0 : -1,
    onFocus: () => setMoved(index),
    onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const next = (index + step + count) % count;
      e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(":scope > button")[next]?.focus();
      onMove?.(next);
    },
  });
}

export function ChipGroup({
  label,
  hint,
  options,
  selected,
  onChange,
}: {
  label: string;
  hint?: string;
  options: readonly string[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const roving = useRovingFocus(options.length, options.findIndex((o) => selected.includes(o)));
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option, index) => {
          const on = selected.includes(option);
          return (
            <button
              type="button"
              key={option}
              {...roving(index)}
              aria-pressed={on}
              onClick={() => onChange(on ? selected.filter((i) => i !== option) : [...selected, option])}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-sm transition-colors ${
                on ? "border-primary bg-primary text-white" : "border-stone-300 bg-surface text-stone-700 hover:bg-stone-100"
              }`}
            >
              {on && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              {option}
            </button>
          );
        })}
      </div>
      {hint && <p className="mt-2 text-xs text-stone-500">{hint}</p>}
    </fieldset>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  // With nothing chosen the buttons are white and bordered, so the control does not read as disabled.
  const empty = !options.some((o) => o.value === value);
  return (
    <div role="group" aria-label={label} className={`flex rounded-xl bg-stone-200/70 p-1 ${empty ? "gap-1" : ""}`}>
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-[44px] flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-colors sm:min-h-[38px] ${
            value === o.value ? "bg-seg text-stone-900 shadow-sm" : empty ? "border border-stone-300 bg-surface text-stone-800 hover:bg-stone-100" : "text-stone-600 hover:text-stone-900"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start justify-between gap-4 py-3">
      <span>
        <span id={`${id}-l`} className="block text-sm font-semibold text-stone-900">{label}</span>
        {description && <span id={`${id}-d`} className="mt-0.5 block text-sm text-stone-600">{withContactLink(description)}</span>}
      </span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-l`}
        aria-describedby={description ? `${id}-d` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="flex h-11 w-12 shrink-0 items-center disabled:opacity-50"
      >
        <span className={`relative h-7 w-12 rounded-full transition-colors ${checked ? "bg-primary" : "bg-stone-400"}`}>
          <span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : ""}`} />
        </span>
      </button>
    </label>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <svg viewBox="0 0 120 32" className="mb-5 h-8 w-28 text-brand-300" aria-hidden="true">
        <path d="M2 20c18 0 20-14 36-14s22 20 40 20 22-14 40-14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 6" />
        <circle cx="38" cy="6" r="5" fill="#f2a31b" />
        <circle cx="78" cy="26" r="5" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
      <h2 className="text-lg font-semibold text-stone-900">{title}</h2>
      {children && <div className="mt-1.5 max-w-md text-sm text-stone-600">{children}</div>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="card flex flex-col items-center gap-4 px-6 py-12 text-center">
      <p className="max-w-md text-sm text-stone-700">{withContactLink(message)}</p>
      <Button variant="secondary" onClick={onRetry}>Try again</Button>
    </div>
  );
}

/** Tab state kept in the URL so refresh, sharing and the Android back button all work. */
export function useTab<T extends string>(keys: readonly T[], initial: T): [T, (next: T) => void] {
  const [tab, setTab] = useState<T>(initial);
  useEffect(() => {
    const read = () => {
      const value = new URLSearchParams(window.location.search).get("tab") as T | null;
      setTab(value && keys.includes(value) ? value : initial);
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const go = useCallback(
    (next: T) => {
      // Waits while a sheet's history entry is on top (see Sheet).
      afterSheets(() => {
        setTab(next);
        const url = next === initial ? window.location.pathname : `${window.location.pathname}?tab=${next}`;
        if (url !== window.location.pathname + window.location.search) window.history.pushState(null, "", url);
        window.scrollTo(0, 0);
      });
    },
    [initial]
  );
  return [tab, go];
}

/** The current address with one key set or removed. */
function addressWith(key: string, value: string | null, extra: Record<string, string> = {}, drop: string[] = []) {
  const params = new URLSearchParams(window.location.search);
  for (const k of drop) params.delete(k);
  if (value === null) params.delete(key);
  else params.set(key, value);
  for (const [k, v] of Object.entries(extra)) params.set(k, v);
  const query = params.toString();
  return window.location.pathname + (query ? `?${query}` : "");
}

/** One key of the address, re-read on Back and Forward. */
function useAddressKey(key: string, initial: string | null) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    const read = () => setValue(new URLSearchParams(window.location.search).get(key));
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [key]);
  return [value, setValue] as const;
}

/** One more address key with history, beside useTab: an open chat, a sub-view. */
export function useUrlState(key: string, initial: string | null = null): [string | null, (next: string | null) => void] {
  const [value, setValue] = useAddressKey(key, initial);
  const set = useCallback(
    (next: string | null) => {
      afterSheets(() => {
        const ours = (window.history.state as { urlKey?: string } | null)?.urlKey === key;
        if (next === null && ours) {
          window.history.back();
          return;
        }
        setValue(next);
        const url = addressWith(key, next);
        if (url === window.location.pathname + window.location.search) return;
        if (next === null) window.history.replaceState(null, "", url);
        else window.history.pushState({ urlKey: key }, "", url);
      });
    },
    [key, setValue]
  );
  return [value, set];
}

/** On every view change: set the page title and move focus to the view's heading. */
export function useViewFocus(key: string, title: string) {
  useEffect(() => {
    document.title = title;
    const heading = document.querySelector<HTMLElement>("[data-view-heading]") ?? document.querySelector<HTMLElement>("main h1");
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }, [key, title]);
}

/**
 * History for a flow of steps (`?step=`). Each entry carries its depth, so the entries under
 * any step are exactly the earlier steps of the same visit.
 */
export function useStepHistory(flow: string, initial: string | null = null) {
  const [step, setStep] = useAddressKey("step", initial);
  const [actions] = useState(() => {
    const depth = () => {
      const state = window.history.state as { flow?: string; depth?: number } | null;
      return state?.flow === flow ? state.depth ?? 0 : 0;
    };
    return {
      depth,
      next(to: string, extra?: Record<string, string>) {
        afterSheets(() => {
          setStep(to);
          window.history.pushState({ flow, depth: depth() + 1 }, "", addressWith("step", to, extra));
        });
      },
      /** Puts another step in place of this one, for an address that is out of order. */
      replace(to: string) {
        setStep(to);
        window.history.replaceState({ flow, depth: depth() }, "", addressWith("step", to, {}, ["return"]));
      },
      /** A step opened by "Change" returns to where it came from. */
      returnFrom: () => window.history.back(),
      back(previous: string) {
        if (depth() > 0) return window.history.back();
        setStep(previous);
        window.history.replaceState({ flow, depth: 0 }, "", addressWith("step", previous, {}, ["return"]));
      },
      /** Drops the flow's entries, for the hand-offs out of it. */
      collapse() {
        const above = depth();
        if (above === 0) return Promise.resolve();
        return new Promise<void>((resolve) => {
          window.addEventListener("popstate", () => resolve(), { once: true });
          window.history.go(-above);
        });
      },
    };
  });
  return { step, ...actions };
}
