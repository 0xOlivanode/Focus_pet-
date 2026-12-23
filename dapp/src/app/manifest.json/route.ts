import { NextResponse } from "next/server";

export const dynamic = "force-static";

/** What the app looks like when it's installed on a phone. */
export function GET() {
  return NextResponse.json({
    name: "FocusPet",
    short_name: "FocusPet",
    description: "Put your phone down and watch your pet grow.",
    id: "/app",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    theme_color: "#000000",
    background_color: "#000000",
    categories: ["productivity", "games", "education"],
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }, { headers: { "Content-Type": "application/manifest+json" } });
}
