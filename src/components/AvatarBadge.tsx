"use client";

import { Lock } from "lucide-react";
import { initialsOf } from "@/lib/constants";

export function AvatarBadge({
  name,
  tone,
  blur = false,
  size = "md",
}: {
  name: string;
  tone?: string;
  blur?: boolean;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const sizeClass = {
    sm: "h-10 w-10 text-sm rounded-xl",
    md: "h-14 w-14 text-lg rounded-2xl",
    lg: "h-20 w-20 text-2xl rounded-2xl",
    xl: "h-24 w-24 text-3xl rounded-3xl",
  }[size];

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden font-serif font-bold text-white shadow-inner ${sizeClass}`}
      style={{
        background: `linear-gradient(135deg, ${tone || "#be123c"} 0%, #1f2937 140%)`,
      }}
    >
      <span className={blur ? "blur-sm opacity-60 select-none" : ""}>
        {initialsOf(name)}
      </span>
      {blur && (
        <span className="absolute inset-0 flex items-center justify-center bg-black/20">
          <Lock className="h-4 w-4 text-white drop-shadow" />
        </span>
      )}
    </div>
  );
}
