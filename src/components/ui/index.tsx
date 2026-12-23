"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { Check, Loader2, X } from "lucide-react";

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

/** Form error that brings itself into view, since forms often scroll. */
export function FormError({ message, className = "" }: { message: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message) ref.current?.scrollIntoView({ block: "nearest" });
  }, [message]);
  if (!message) return null;
  return <p ref={ref} role="alert" className={`rounded-xl bg-rose-50 px-4 py-3 text-[15px] text-rose-700 ${className}`}>{message}</p>;
}

/** Modal surface on the native dialog: focus trap, Escape and top layer come from the browser. */
export function Sheet({
  title,
  onClose,
  children,
  footer,
  size = "md",
  hideHeader = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  hideHeader?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      dialog.close();
    };
  }, []);

  const width = { sm: "sm:max-w-md", md: "sm:max-w-xl", lg: "sm:max-w-3xl", xl: "sm:max-w-5xl" }[size];
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedBackdrop.current) onClose();
      }}
      className={`sheet m-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-hidden rounded-t-3xl bg-surface p-0 text-stone-900 shadow-lift sm:m-auto sm:rounded-3xl ${width}`}
    >
      <div className="flex max-h-[94dvh] flex-col">
        <div className={hideHeader ? "sr-only" : "no-print flex items-center justify-between gap-3 border-b border-stone-200 py-2.5 pl-5 pr-3"}>
          <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
          {!hideHeader && (
            <button type="button" onClick={onClose} className="icon-btn" aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer && (
          <div className="no-print border-t border-stone-200 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>
        )}
      </div>
    </dialog>
  );
}

type ToastAction = { label: string; run: () => void };
const ToastContext = createContext<(message: string, action?: ToastAction) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState("");
  const [action, setAction] = useState<ToastAction | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = useCallback((text: string, next?: ToastAction) => {
    setMessage(text);
    setAction(next ?? null);
    const el = ref.current;
    // Re-opening the popover lifts it above any dialog opened since.
    if (el && typeof el.showPopover === "function") {
      if (el.matches(":popover-open")) el.hidePopover();
      el.showPopover();
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setMessage("");
      setAction(null);
      if (el?.matches(":popover-open")) el.hidePopover();
    }, next ? 7000 : 4500);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        ref={ref}
        popover="manual"
        role="status"
        className="fixed inset-x-4 bottom-24 top-auto m-0 mx-auto w-fit max-w-[calc(100vw-2rem)] rounded-xl border-0 bg-plum px-4 py-3 text-sm font-medium text-white shadow-lift lg:bottom-8"
      >
        <span className="flex items-center gap-4">
          {message}
          {action && (
            <button type="button" className="-my-1 min-h-[36px] shrink-0 rounded-lg px-2 font-semibold text-marigold-soft underline underline-offset-4" onClick={() => { const run = action.run; clearTimeout(timer.current); setMessage(""); setAction(null); if (ref.current?.matches(":popover-open")) ref.current.hidePopover(); run(); }}>
              {action.label}
            </button>
          )}
        </span>
      </div>
    </ToastContext.Provider>
  );
}

export function Field({
  label,
  hint,
  className = "",
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div className={className}>
      <label className="label" htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <p className="mt-1.5 text-xs text-stone-500">{hint}</p>}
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
  required,
  className,
}: {
  label: string;
  value: string;
  options: readonly (string | { value: string; label: string })[];
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  required?: boolean;
  className?: string;
}) {
  const items = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  // Keep values entered elsewhere (e.g. by an admin) selectable.
  if (value && !items.some((o) => o.value === value)) items.unshift({ value, label: value });
  return (
    <Field label={label} hint={hint} className={className}>
      {(id) => (
        <select id={id} className="input" value={value} required={required} onChange={(e) => onChange(e.target.value)}>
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
  className,
  onChange,
  ...rest
}: { label: string; hint?: string; onChange: (value: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange">) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id) => <input id={id} className="input" onChange={(e) => onChange(e.target.value)} {...rest} />}
    </Field>
  );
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
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const on = selected.includes(option);
          return (
            <button
              type="button"
              key={option}
              aria-pressed={on}
              onClick={() => onChange(on ? selected.filter((i) => i !== option) : [...selected, option])}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-sm transition-colors ${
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
  return (
    <div role="group" aria-label={label} className="flex rounded-xl bg-stone-200/70 p-1">
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-[38px] flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-colors ${
            value === o.value ? "bg-surface text-stone-900 shadow-sm" : "text-stone-600 hover:text-stone-900"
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
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <label htmlFor={id} className="text-sm font-semibold text-stone-900">{label}</label>
        {description && <p id={`${id}-d`} className="mt-0.5 text-sm text-stone-600">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? `${id}-d` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? "bg-primary" : "bg-stone-300"}`}
      >
        <span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : ""}`} />
      </button>
    </div>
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
      <p className="max-w-md text-sm text-stone-700">{message}</p>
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
      setTab(next);
      const url = next === initial ? window.location.pathname : `${window.location.pathname}?tab=${next}`;
      if (url !== window.location.pathname + window.location.search) window.history.pushState(null, "", url);
      window.scrollTo(0, 0);
    },
    [initial]
  );
  return [tab, go];
}
