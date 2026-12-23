"use client";

import { useEffect } from "react";
import { rememberInviter } from "@/lib/referral";

/** Remembers who invited this visitor, whichever page they land on. */
export function ReferralCapture() {
  useEffect(() => rememberInviter(window.location.search), []);
  return null;
}
