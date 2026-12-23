import { CircleHelp, ChartColumn, Home, ShoppingBag, Trophy, type LucideIcon } from "lucide-react";

export interface Destination {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Can be seen without signing in. */
  open?: boolean;
}

export const DESTINATIONS: readonly Destination[] = [
  { href: "/app", label: "Home", icon: Home },
  { href: "/app/shop", label: "Shop", icon: ShoppingBag },
  { href: "/app/leaderboard", label: "Leaderboard", icon: Trophy, open: true },
  { href: "/app/activities", label: "Activity", icon: ChartColumn },
  { href: "/app/guide", label: "Guide", icon: CircleHelp, open: true },
];

const OPEN_PAGES = [...DESTINATIONS.filter((d) => d.open).map((d) => d.href), "/app/competition"];
export const isOpenPage = (path: string) => OPEN_PAGES.includes(path);
