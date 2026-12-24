import { ImageResponse } from "next/og";
import { APP_NAME } from "@/lib/branding";

export const alt = `${APP_NAME}: free matrimony`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 90px", background: "#3d0f2f", color: "#ffffff" }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <svg width="96" height="96" viewBox="0 0 64 64">
            <rect width="64" height="64" rx="16" fill="#2a0a21" />
            <path d="M8 41c8 0 9-20 19-20 9 0 9 22 18 22 7 0 6-14 11-18" fill="none" stroke="#f2a31b" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="25.5" cy="21.5" r="6.5" fill="#fff" />
            <circle cx="43.5" cy="42.5" r="6.5" fill="#fff" />
          </svg>
          <div style={{ display: "flex", marginLeft: 28, fontSize: 64 }}>{APP_NAME}</div>
        </div>
        <div style={{ display: "flex", marginTop: 56, fontSize: 68, lineHeight: 1.15, maxWidth: 1000 }}>Marriage begins with two people saying yes.</div>
        <div style={{ display: "flex", marginTop: 40, fontSize: 32, color: "#f2a31b" }}>Free matrimony. Your number stays private until you both say yes.</div>
      </div>
    ),
    size
  );
}
