import type { ReactNode } from "react";
import Link from "next/link";
import { LegalFooter } from "./LegalFooter";

export interface Clause {
  title: string;
  body: ReactNode;
}

export function LegalPage({ title, updated, children, clauses }: { title: string; updated: string; children?: ReactNode; clauses: readonly Clause[] }) {
  return (
    <>
      <main className="mx-auto max-w-2xl px-5 py-10 sm:py-16">
        <Link href="/" className="inline-flex min-h-11 items-center text-sm text-neutral-400 transition-colors hover:text-white">← FocusPet</Link>
        <h1 className="mt-6 text-4xl font-medium tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-3 text-sm text-neutral-500">Last updated {updated}</p>
        {children}
        <div className="mt-10 space-y-9 leading-relaxed text-neutral-300 [&_a]:text-white [&_a]:underline [&_a]:underline-offset-4 [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
          {clauses.map(({ title, body }) => <section key={title}><h2 className="mb-2 text-lg font-semibold text-white">{title}</h2>{body}</section>)}
        </div>
      </main>
      <LegalFooter />
    </>
  );
}
