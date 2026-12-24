import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sutra Matrimony",
    short_name: "Sutra",
    description: "Matrimony for people who are serious about marriage.",
    id: "/",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#3d0f2f",
    theme_color: "#3d0f2f",
    categories: ["lifestyle", "social"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    screenshots: [
      { src: "/screenshots/matches.png", sizes: "585x1266", type: "image/png", form_factor: "narrow", label: "Matches" },
      { src: "/screenshots/profile.png", sizes: "585x1266", type: "image/png", form_factor: "narrow", label: "A profile" },
    ],
    shortcuts: [
      { name: "Interests", url: "/dashboard?tab=interests", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Chats", url: "/dashboard?tab=chats", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
