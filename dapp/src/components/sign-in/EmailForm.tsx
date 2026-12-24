"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";

const looksLikeEmail = (value: string) => /^\S+@\S+\.\S{2,}$/.test(value);

export function EmailForm({ onEmail, placeholder = "you@email.com" }: { onEmail: (email: string) => void; placeholder?: string }) {
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<string>();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim().toLowerCase();
    if (looksLikeEmail(address)) onEmail(address);
    else setProblem("That email doesn't look right.");
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="flex items-center gap-1 rounded-full border border-line bg-surface p-1 transition-colors focus-within:border-neutral-500">
        <input
          type="email"
          value={email}
          onChange={(e) => { setEmail(e.target.value); setProblem(undefined); }}
          placeholder={placeholder}
          aria-label="Your email"
          aria-invalid={!!problem}
          autoComplete="email"
          inputMode="email"
          className="min-w-0 flex-1 bg-transparent px-4 text-base outline-none placeholder:text-neutral-600"
        />
        <Button type="submit" size="sm" disabled={!email}>Continue</Button>
      </div>
      {problem && <p role="alert" className="mt-2 text-sm text-red-300">{problem}</p>}
    </form>
  );
}
