import type { Metadata } from "next";
import { GoogleCallback } from "@/components/sign-in/GoogleCallback";

export const metadata: Metadata = { title: "Signing in", robots: { index: false } };

export default function CallbackPage() {
  return <GoogleCallback />;
}
