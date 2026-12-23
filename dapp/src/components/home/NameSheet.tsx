"use client";

import { useState, type FormEvent } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Spinner";
import { useNameCheck, type NameState } from "@/hooks/useNameCheck";
import { cn } from "@/lib/cn";
import { hasOwnName, type Pet } from "@/lib/game/pet";
import { useGame } from "@/providers/game";
import { usePlayer } from "@/providers/session";

const MAX_PET_NAME = 24;
const MESSAGES: Partial<Record<NameState, string>> = {
  invalid: "3 to 32 letters, numbers or underscores.",
  taken: "Taken. Try another one.",
  free: "It's yours if you want it.",
};
const FIELD = "h-14 w-full rounded-2xl border bg-raised px-4 text-base text-white outline-none transition-colors placeholder:text-neutral-500 focus:border-gold";

function NameForm({ pet, onDone }: { pet: Pet; onDone: () => void }) {
  const { address } = usePlayer();
  const { saveNames } = useGame();
  const [petName, setPetName] = useState(hasOwnName(pet) ? pet.petName : "");
  const [username, setUsername] = useState(pet.username);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string>();
  const check = useNameCheck(username, address);
  const unchanged = username === pet.username; // some older names are longer than today's rules
  const nameOk = username === "" || unchanged || check === "free" || check === "unknown";
  const message = unchanged ? undefined : MESSAGES[check];

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setProblem(undefined);
    setSaving(true);
    const error = await saveNames(username, petName.trim());
    setSaving(false);
    if (!error) onDone();
    else if (error.kind !== "cancelled") setProblem(error.message);
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-5">
      <label className="block">
        <span className="mb-2 block text-sm font-medium">Pet name</span>
        <input value={petName} onChange={(e) => setPetName(e.target.value)} maxLength={MAX_PET_NAME} placeholder="Rex, Nyx, Biscuit…" autoComplete="off" enterKeyHint="next" className={cn(FIELD, "border-line")} />
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-medium">Your username <span className="font-normal text-neutral-500">(optional)</span></span>
        <span className="relative block">
          <span aria-hidden className="absolute inset-y-0 left-4 flex items-center text-neutral-500">@</span>
          <input value={username} onChange={(e) => setUsername(e.target.value.trim())} maxLength={32} placeholder="yourname" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" aria-invalid={check === "taken" || check === "invalid"} aria-describedby="username-hint" className={cn(FIELD, "pr-11 pl-8", !unchanged && (check === "taken" || check === "invalid") ? "border-red-500/60" : "border-line")} />
          <span aria-hidden className="absolute inset-y-0 right-4 flex items-center">
            {!unchanged && (check === "checking" ? <Spinner className="size-4" /> : check === "free" ? <Check size={17} className="text-emerald-400" /> : check === "taken" ? <X size={17} className="text-red-400" /> : null)}
          </span>
        </span>
        <span id="username-hint" role="status" className={cn("mt-2 block min-h-5 text-sm", check === "free" ? "text-emerald-400" : check === "taken" || check === "invalid" ? "text-red-300" : "text-neutral-500")}>{message ?? "Shown on the leaderboard."}</span>
      </label>
      {problem && <p role="alert" className="text-sm text-red-300">{problem}</p>}
      <Button type="submit" loading={saving} disabled={!petName.trim() || !nameOk || (unchanged && petName.trim() === pet.petName)}>Save</Button>
    </form>
  );
}

export function NameSheet({ pet, open, onClose }: { pet: Pet; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={hasOwnName(pet) ? "Edit names" : "Name your pet"} description="Names are public. You can change them any time, for free.">
      <NameForm pet={pet} onDone={onClose} />
    </Sheet>
  );
}
