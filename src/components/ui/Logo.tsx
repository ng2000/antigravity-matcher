import { APP_NAME } from "@/lib/branding";

/** Two knots on one thread. */
export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#3d0f2f" />
      <path
        d="M8 41c8 0 9-20 19-20 9 0 9 22 18 22 7 0 6-14 11-18"
        fill="none"
        stroke="#f2a31b"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="25.5" cy="21.5" r="6.5" fill="#fff" />
      <circle cx="43.5" cy="42.5" r="6.5" fill="#fff" />
    </svg>
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      <span className={`font-serif text-2xl leading-none ${light ? "text-white" : "text-stone-900"}`}>{APP_NAME}</span>
    </span>
  );
}
