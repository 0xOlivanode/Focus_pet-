import Link from "next/link";
import { SUPPORT_EMAIL } from "@/config/env";

const LINK = "inline-flex min-h-10 items-center transition-colors hover:text-white";

export function LegalFooter() {
  return (
    <footer className="flex flex-wrap items-center justify-center gap-x-5 px-4 pt-8 pb-[max(2rem,env(safe-area-inset-bottom))] text-xs text-neutral-500">
      <Link href="/privacy" className={LINK}>Privacy Policy</Link>
      <Link href="/terms" className={LINK}>Terms of Service</Link>
      <a href={`mailto:${SUPPORT_EMAIL}`} className={LINK}>Support</a>
    </footer>
  );
}
