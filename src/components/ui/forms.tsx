"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import { messageOf } from "@/lib/client";
import { echoDate, partsOf, readDate, type DateParts } from "@/lib/date-of-birth";
import { calcAge } from "@/lib/matching";
import { Button, Field, Sheet, Spinner, useFieldMessages, useRovingFocus, type SheetHandle } from "./index";

/* ---------------------------------------------------------------- ChoiceGroup */

export interface Choice {
  value: string;
  label: string;
  /** A second line, shown on cards. */
  sub?: string;
}
type Choices = readonly (string | Choice)[];
const toChoices = (options: Choices): Choice[] => options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));

const chipClass = (on: boolean) =>
  `inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 text-sm transition-colors ${
    on ? "border-primary bg-primary text-white" : "border-stone-300 bg-surface text-stone-700 hover:bg-stone-100"
  }`;

/** Single choice from visible buttons. */
export function ChoiceGroup({
  label,
  hint,
  error,
  options,
  value,
  onChange,
  size = "chip",
  className,
  selectOnMove = true,
  hideLabel = false,
}: {
  /** The label is read out but not drawn, when the text above already says it. */
  hideLabel?: boolean;
  label: string;
  hint?: string;
  error?: string;
  options: Choices;
  value: string;
  onChange: (value: string) => void;
  size?: "chip" | "card";
  className?: string;
  /** Off where choosing changes the screen: the arrow keys then only move, and Space chooses. */
  selectOnMove?: boolean;
}) {
  const items = toChoices(options);
  const { id, aria, messages } = useFieldMessages(hint, error);
  const roving = useRovingFocus(items.length, items.findIndex((o) => o.value === value), selectOnMove ? (index) => onChange(items[index].value) : undefined);
  return (
    <div className={className}>
      <p id={id} className={hideLabel ? "sr-only" : "label"}>{label}</p>
      <div role="radiogroup" aria-labelledby={id} {...aria} className={size === "card" ? "grid gap-2" : "flex flex-wrap gap-2"}>
        {items.map((o, index) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              {...roving(index)}
              onClick={() => onChange(o.value)}
              className={
                size === "card"
                  ? `flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${on ? "border-primary bg-brand-50 ring-1 ring-primary" : "border-stone-300 bg-surface hover:bg-stone-100"}`
                  : chipClass(on)
              }
            >
              {size === "card" ? (
                <>
                  <span>
                    <span className="block font-semibold text-stone-900">{o.label}</span>
                    {o.sub && <span className="mt-0.5 block text-sm text-stone-600">{o.sub}</span>}
                  </span>
                  {on && <Check className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />}
                </>
              ) : (
                <>
                  {on && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  {o.label}
                </>
              )}
            </button>
          );
        })}
      </div>
      {messages}
    </div>
  );
}

/* ---------------------------------------------------------------- Picker */

interface PickerOptions {
  options?: Choices;
  /** Values offered as chips above the list. */
  common?: readonly string[];
  /** Adds an "Other" row with a text box. */
  other?: boolean;
  multi?: boolean;
  /** Looks results up as the member types, in place of filtering `options`. */
  source?: (query: string) => Promise<Choices>;
  /** Only for the place search, so the keyboard does not cover a short list. */
  autoFocusSearch?: boolean;
  searchLabel?: string;
  /** The label of the text box under "Other". */
  otherLabel?: string;
  otherMax?: number;
  /** The value the list opens scrolled to, when nothing is chosen. */
  startAt?: string;
}

export function PickerSheet({
  title,
  selected,
  onChange,
  onClose,
  options = [],
  common = [],
  other = false,
  multi = false,
  source,
  autoFocusSearch = false,
  searchLabel = "Search",
  otherLabel = "Other",
  otherMax = 60,
  startAt,
  footer,
}: PickerOptions & { title: string; selected: string[]; onChange: (next: string[]) => void; onClose: () => void; footer?: React.ReactNode }) {
  const items = toChoices(options);
  const searchable = items.length > 20 || Boolean(source);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Choice[]>([]);
  const [state, setState] = useState<"idle" | "busy">("idle");
  const [problem, setProblem] = useState("");
  // Anything chosen that is not in the list was typed under "Other".
  const typed = other && !source ? selected.filter((v) => !items.some((o) => o.value === v)) : [];
  const [otherOpen, setOtherOpen] = useState(typed.length > 0);
  const [otherText, setOtherText] = useState(typed[0] ?? "");
  const searchRef = useRef<HTMLInputElement>(null);
  // Closing through the sheet takes its history entry away first, so nothing steps back later.
  const sheet = useRef<SheetHandle>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const openAt = useRef(selected[0] ?? startAt);
  // After the sheet has opened: nothing inside a closed dialog can be scrolled.
  useEffect(() => {
    const index = items.findIndex((o) => o.value === openAt.current);
    if (startAt && index >= 0) listRef.current?.children[index]?.scrollIntoView({ block: "center" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const sourceRef = useRef(source);
  sourceRef.current = source;

  // After the sheet has opened: a field inside a closed dialog cannot take focus.
  useEffect(() => {
    if (autoFocusSearch) searchRef.current?.focus();
  }, [autoFocusSearch]);
  const asynchronous = Boolean(source);
  useEffect(() => {
    if (!asynchronous) return;
    let live = true;
    const timer = setTimeout(async () => {
      setState("busy");
      try {
        const next = await sourceRef.current?.(query.trim());
        if (!live) return;
        setFound(toChoices(next ?? []));
        setProblem("");
      } catch (err) {
        if (!live) return;
        setFound([]);
        setProblem(messageOf(err));
      }
      setState("idle");
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [asynchronous, query]);

  const needle = query.trim().toLowerCase();
  const shown = source ? found : needle ? items.filter((o) => o.label.toLowerCase().includes(needle)) : items;
  const pick = (value: string) => {
    if (multi) onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);
    else {
      onChange([value]);
      sheet.current?.close();
    }
  };
  const useOther = () => {
    const value = otherText.trim();
    if (!value) return;
    if (multi) onChange([...selected.filter((v) => !typed.includes(v)), value]);
    else onChange([value]);
    sheet.current?.close();
  };
  const row = "flex min-h-[48px] w-full items-center justify-between gap-3 px-5 py-2 text-left text-[15px] hover:bg-stone-100";

  return (
    <Sheet ref={sheet} title={title} full onClose={onClose} footer={footer ?? (multi ? <Button className="w-full" onClick={() => sheet.current?.close()}>Done</Button> : undefined)}>
      {(searchable || common.length > 0) && (
        <div className="sticky top-0 z-10 space-y-3 border-b border-stone-200 bg-surface p-4">
          {searchable && <input ref={searchRef} type="search" aria-label={searchLabel} placeholder={searchLabel} className="input" value={query} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} onChange={(e) => setQuery(e.target.value)} />}
          {common.length > 0 && !needle && (
            <div className="flex flex-wrap gap-2">
              {common.map((value) => (
                <button key={value} type="button" aria-pressed={selected.includes(value)} className={chipClass(selected.includes(value))} onClick={() => pick(value)}>
                  {items.find((o) => o.value === value)?.label ?? value}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {state === "busy" && <p role="status" className="flex items-center gap-2 px-5 py-3 text-sm text-stone-600"><Spinner /><span className="sr-only">Searching</span></p>}
      {problem && <p role="alert" className="px-5 py-3 text-sm text-rose-700">{problem}</p>}
      <ul ref={listRef} className="divide-y divide-stone-200">
        {shown.map((o) => {
          const on = selected.includes(o.value);
          return (
            <li key={o.value}>
              <button type="button" aria-pressed={on} className={row} onClick={() => pick(o.value)}>
                <span>
                  {o.label}
                  {o.sub && <span className="block text-sm text-stone-600">{o.sub}</span>}
                </span>
                {on && <Check className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />}
              </button>
            </li>
          );
        })}
        {other && (
          <li>
            <button type="button" aria-expanded={otherOpen} className={row} onClick={() => setOtherOpen((open) => !open)}>Other</button>
            {otherOpen && (
              <form className="flex gap-2 px-5 pb-4" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); useOther(); }}>
                <input aria-label={otherLabel} placeholder={otherLabel === "Other" ? undefined : otherLabel} className="input" maxLength={otherMax} value={otherText} onChange={(e) => setOtherText(e.target.value)} />
                <Button type="submit">Done</Button>
              </form>
            )}
          </li>
        )}
      </ul>
    </Sheet>
  );
}

/** Looks like an input and opens a full-height list. */
export function PickerField({
  label,
  hint,
  error,
  value,
  onChange,
  placeholder = "Choose",
  className,
  title,
  ...picker
}: PickerOptions & {
  label: string;
  hint?: string;
  error?: string;
  value: string | string[];
  onChange: (value: string & string[]) => void;
  placeholder?: string;
  className?: string;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  const items = toChoices(picker.options ?? []);
  const shown = selected.map((v) => items.find((o) => o.value === v)?.label ?? v).join(", ");
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(id, aria) => (
        <>
          <button id={id} type="button" {...aria} aria-haspopup="dialog" className="input flex min-h-[44px] items-center justify-between gap-2 text-left" onClick={() => setOpen(true)}>
            <span className={shown ? "" : "text-stone-500"}>{shown || placeholder}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-stone-500" aria-hidden="true" />
          </button>
          {open && (
            <PickerSheet
              {...picker}
              title={title ?? label}
              selected={selected}
              onChange={(next) => onChange((Array.isArray(value) ? next : next[0] ?? "") as string & string[])}
              onClose={() => setOpen(false)}
            />
          )}
        </>
      )}
    </Field>
  );
}

/* ---------------------------------------------------------------- DateOfBirthField */

const BOXES = [
  { key: "day", label: "Day", max: 2, hint: "bday-day", width: "w-20" },
  { key: "month", label: "Month", max: 2, hint: "bday-month", width: "w-20" },
  { key: "year", label: "Year", max: 4, hint: "bday-year", width: "w-28" },
] as const;

export function DateOfBirthField({
  value,
  onChange,
  label = "Date of birth",
  hint,
  error,
  autoFill = false,
  className,
  initialParts,
}: {
  /** "YYYY-MM-DD", or "" until the three boxes make a real date. */
  value: string;
  /** `problem` is the message to show if the screen's button is pressed now. */
  onChange: (value: string, problem: string, parts: DateParts) => void;
  /** A half-typed date to start from, for a screen that keeps what was typed. */
  initialParts?: DateParts;
  label?: string;
  hint?: string;
  error?: string;
  /** Lets the browser fill the date: only for the signed-in person's own. */
  autoFill?: boolean;
  className?: string;
}) {
  const [parts, setParts] = useState<DateParts>(() => initialParts ?? partsOf(value));
  const { id, aria, messages } = useFieldMessages(hint, error);
  // A date set from outside replaces what is in the boxes; typing does not come back here.
  useEffect(() => {
    if (value) setParts((current) => (readDate(current).iso === value ? current : partsOf(value)));
  }, [value]);
  const { iso } = readDate(parts);

  return (
    <fieldset className={className} aria-describedby={aria["aria-describedby"]}>
      <legend id={id} className="label">{label}</legend>
      <div className="flex gap-2">
        {BOXES.map((box) => (
          <label key={box.key} className={`block ${box.width}`}>
            <span className="mb-1 block text-xs text-stone-600">{box.label}</span>
            <input
              className="input"
              inputMode="numeric"
              maxLength={box.max}
              autoComplete={autoFill ? box.hint : "off"}
              {...aria}
              value={parts[box.key]}
              onChange={(e) => {
                const next = { ...parts, [box.key]: e.target.value.replace(/\D/g, "").slice(0, box.max) };
                setParts(next);
                const read = readDate(next);
                onChange(read.iso, read.error, next);
              }}
            />
          </label>
        ))}
      </div>
      <p aria-live="polite" className={iso ? "mt-1.5 text-sm font-medium text-stone-700" : "sr-only"}>{iso ? echoDate(iso, calcAge(iso)) : ""}</p>
      {messages}
    </fieldset>
  );
}

/* ---------------------------------------------------------------- PasswordField */

export function PasswordField({
  label,
  hint,
  error,
  className,
  onChange,
  ...rest
}: { label: string; hint?: string; error?: string; onChange: (value: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "type">) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(id, aria) => (
        <div className="relative">
          <input id={id} {...aria} type={show ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} className="input pr-20" onChange={(e) => onChange(e.target.value)} {...rest} />
          <button
            type="button"
            aria-label={show ? "Hide password" : "Show password"}
            aria-pressed={show}
            onClick={() => setShow((on) => !on)}
            className="absolute inset-y-0 right-0 min-w-[4rem] rounded-r-xl px-3 text-sm font-semibold text-brand-700"
          >
            {show ? "Hide" : "Show"}
          </button>
        </div>
      )}
    </Field>
  );
}

/* ---------------------------------------------------------------- StickyActions */

/**
 * The bar at the bottom of a step or long form. Pass the main button as `children`, with `back`
 * for a quiet button beside it, or two children and `equal` for two choices of the same weight.
 * Give the page the `pad-actions` class so nothing sits behind the bar.
 */
export function StickyActions({
  children,
  back,
  equal = false,
  above,
  below,
  className = "",
}: {
  children: React.ReactNode;
  back?: React.ReactNode;
  equal?: boolean;
  /** A message that belongs to no field, directly above the buttons. */
  above?: React.ReactNode;
  /** A line under the buttons. */
  below?: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    const root = document.documentElement;
    const report = () => root.style.setProperty("--actions-h", `${bar.offsetHeight}px`);
    report();
    const observer = new ResizeObserver(report);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--actions-h");
    };
  }, [id]);
  return (
    <div ref={ref} className={`no-print fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 ${className}`}>
      {above && <div className="mx-auto mb-3 max-w-xl">{above}</div>}
      <div className={`mx-auto max-w-xl gap-2 ${equal ? "grid grid-cols-2" : "flex items-center [&>*:last-child]:flex-1"}`}>
        {!equal && back}
        {children}
      </div>
      {below && <p className="mx-auto mt-2 max-w-xl text-center text-xs text-stone-600">{below}</p>}
    </div>
  );
}

/** Scrolls a follow-up question into view above the bottom bar (the page's scroll padding leaves room for it). */
export function revealAbove(element: Element | null) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  element?.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
}
