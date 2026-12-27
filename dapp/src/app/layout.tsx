import type { Metadata, Viewport } from "next";
import { Anton, DM_Sans, Outfit } from "next/font/google";
import { PictureRetry } from "@/components/layout/PictureRetry";
import { ReferralCapture } from "@/components/layout/ReferralCapture";
import { APP_URL } from "@/config/env";
import "./globals.css";

const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"] });
const anton = Anton({ variable: "--font-anton-face", subsets: ["latin"], weight: "400" });
const outfit = Outfit({ variable: "--font-outfit-face", subsets: ["latin"] });

const SITE_URL = "https://focus-pet.xyz";
const TITLE = "FocusPet | Focus, and watch it grow";
const DESCRIPTION = "A focus timer with a pet that grows every time you finish a session. Hatch an egg, keep your streak and climb the leaderboard.";

/** Telegram and others keep a picture for as long as its address stays the same. Raise the number whenever it changes. */
const PREVIEW_IMAGE = "/api/og?v=2";

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: "%s | FocusPet" },
  description: DESCRIPTION,
  manifest: "/manifest.json",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "FocusPet" },
  icons: { icon: "/icon.png", apple: "/icons/apple.png" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: PREVIEW_IMAGE, width: 1200, height: 630, alt: "FocusPet" }],
    type: "website",
    url: SITE_URL,
    siteName: "FocusPet",
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [PREVIEW_IMAGE], creator: "@FocusPet" },
  other: {
    "talentapp:project_verification": "858dc14ac0b79bd7e4c08daf20d423ad06a7b12bf81ec6d1c71d98f4187f74f27684f57b35ba49e566b83f0123302c20e02b1fc3ecd0291277535a34cc8bf4d8",
    "fc:frame": "vNext",
    "fc:frame:image": `${SITE_URL}${PREVIEW_IMAGE}`,
    "fc:frame:image:aspect_ratio": "1.91:1",
    "fc:frame:button:1": "🥚 Start focusing",
    "fc:frame:button:1:action": "link",
    "fc:frame:button:1:target": `${APP_URL}/app`,
    "fc:frame:button:2": "🏆 Leaderboard",
    "fc:frame:button:2:action": "link",
    "fc:frame:button:2:target": `${APP_URL}/app/leaderboard`,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${dmSans.variable} ${anton.variable} ${outfit.variable}`}>
      <body className="antialiased">
        <ReferralCapture />
        <PictureRetry />
        {children}
      </body>
    </html>
  );
}
