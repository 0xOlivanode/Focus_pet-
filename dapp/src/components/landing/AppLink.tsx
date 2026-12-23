"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { APP_LINK } from "@/config/env";

const neverChanges = () => () => {};

/** Leads to the app and takes an invite along, because the app lives on another domain. */
export function AppLink({ className, children }: { className?: string; children: ReactNode }) {
  const search = useSyncExternalStore(neverChanges, () => window.location.search, () => "");
  const inviter = new URLSearchParams(search).get("ref");
  const href = inviter ? `${APP_LINK.replace(/\/app$/, "")}/app?ref=${encodeURIComponent(inviter)}` : APP_LINK;
  return <a href={href} className={className}>{children}</a>;
}
