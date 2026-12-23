"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusCard } from "@/components/ui/StatusCard";

/** Shown when a page breaks in a way nobody planned for. */
export default function GameError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => console.error("[FocusPet]", error), [error]);
  return (
    <main className="mx-auto max-w-xl px-4 pt-[calc(var(--header)+3rem)]">
      <StatusCard tone="error" icon={<TriangleAlert size={22} />} title="Something broke on this page" action={<Button onClick={reset}>Try again</Button>}>
        Your pet and your sessions are safe. If this keeps happening, close the app and open it again.
      </StatusCard>
    </main>
  );
}
