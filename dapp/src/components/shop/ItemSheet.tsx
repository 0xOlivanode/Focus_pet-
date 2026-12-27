"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { AddFunds } from "@/components/account/AddFunds";
import { PetFigure } from "@/components/pet/PetFigure";
import { PetScene } from "@/components/pet/PetScene";
import { Button } from "@/components/ui/Button";
import { Meter } from "@/components/ui/Meter";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { isOutfit, SPIRIT_LORE, type Outfit, type ShopItem } from "@/config/items";
import { useUsdtAllowance } from "@/hooks/useAllowance";
import { useBalance } from "@/hooks/useBalance";
import { useNow } from "@/hooks/useNow";
import { usePet } from "@/hooks/usePet";
import { useShop, useWardrobe } from "@/hooks/useShop";
import { cn } from "@/lib/cn";
import type { PlayerError } from "@/lib/errors";
import { formatMoney, formatShortfall } from "@/lib/format";
import type { Look, Price } from "@/lib/game/shop";
import { priceOf, stateOf, stockLeft } from "@/lib/game/shop";
import { EGG, stageFor } from "@/lib/game/stages";
import { oneRequestPerTap } from "@/lib/wallets/types";
import { useGame } from "@/providers/game";
import { usePlayer } from "@/providers/session";
import { ItemPicture } from "./ItemPicture";
import { PriceTag } from "./PriceTag";

/** Left over for the network fees of both steps, or of the last one. MiniPay takes them from the same USDT. */
const FEES_FOR_BOTH = 10_000n; // $0.01
const FEE_TO_PAY = 5_000n;

function Checkout({ item, price, onDone }: { item: ShopItem; price: Price; onDone: () => void }) {
  const { address, currency } = usePlayer();
  const { allow, buy } = useGame();
  const inDollars = currency === "USDT";
  const { data: allowance, isError: allowanceFailed } = useUsdtAllowance(address, inDollars);
  // Another node may still give the old answer for a moment, so remember it here.
  const [allowed, setAllowed] = useState(0n);
  const { data: balance } = useBalance(address, currency);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<PlayerError>();
  const [steps, setSteps] = useState(false);
  const mustAllow = inDollars && allowed < price.amount && (allowance ?? 0n) < price.amount;
  const needed = price.amount + (!inDollars ? 0n : mustAllow ? FEES_FOR_BOTH : FEE_TO_PAY);
  const short = balance !== undefined && balance < needed;

  const next = async () => {
    setBusy(true);
    setProblem(undefined);
    const error = mustAllow ? await allow(item, price.amount) : await buy(item, { itemId: item.id, price: price.amount, currency });
    setBusy(false);
    if (error) {
      setProblem(error);
    } else if (mustAllow) {
      setAllowed(price.amount);
      setSteps(true);
    } else {
      onDone();
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <dl className="flex items-end justify-between gap-4">
        <div><dt className="text-xs text-neutral-500">Price</dt><dd><PriceTag price={price} currency={currency} className="text-2xl" /></dd></div>
        <div className="text-right"><dt className="text-xs text-neutral-500">You have</dt><dd className="text-sm text-neutral-300 tabular-nums">{balance === undefined ? "…" : formatMoney(balance, currency)}</dd></div>
      </dl>
      {problem && <p role="alert" className={cn("text-sm", problem.kind === "cancelled" ? "text-neutral-300" : "text-red-300")}>{problem.message}</p>}
      {problem?.kind === "funds" && !short && <AddFunds />}
      {short ? (
        <>
          <p className="text-sm text-neutral-300">You need {formatShortfall(needed - balance, currency)} more for this{inDollars && balance >= price.amount && " and its small network fee"}.</p>
          <AddFunds />
        </>
      ) : (
        <>
          {inDollars && (mustAllow || steps) && (
            <p role="status" className="text-center text-sm text-neutral-300">
              {mustAllow
                ? <><strong className="font-semibold text-gold-light">Step 1 of 2.</strong> Allow the payment. Nothing is charged yet.</>
                : <><strong className="font-semibold text-gold-light">Step 2 of 2.</strong> Allowed. Now tap to pay and get it.</>}
            </p>
          )}
          <Button size="lg" loading={busy || (inDollars && allowance === undefined && allowed === 0n && !allowanceFailed)} onClick={() => void next()}>
            {mustAllow ? `Allow ${formatMoney(price.amount, currency)}` : inDollars ? `Pay ${formatMoney(price.amount, currency)}` : `Get ${item.name}`}
          </Button>
        </>
      )}
    </div>
  );
}

function ItemDetails({ item, onDone }: { item: ShopItem; onDone: () => void }) {
  const { address, currency, kind } = usePlayer();
  const { claim, wear } = useGame();
  const now = useNow();
  const { data: petState } = usePet(address);
  const { data: shop, isError: shopFailed, refetch } = useShop(currency);
  const { data: wardrobe } = useWardrobe(address);
  const [busy, setBusy] = useState(false);

  const outfit = isOutfit(item) ? item : null;
  const look: Look = outfit ? { ...wardrobe?.look, [outfit.slot]: outfit } : {};
  const worn = outfit !== null && wardrobe?.look[outfit.slot]?.id === item.id;
  // Where every request needs its own tap, the old outfit comes off first.
  const [takenOff, setTakenOff] = useState<string>();
  const other = outfit && !worn ? wardrobe?.look[outfit.slot] : undefined;
  const inTheWay = other && oneRequestPerTap(kind) && other.id !== takenOff ? other : null;
  const state = shop && wardrobe ? stateOf(item, shop, wardrobe, petState?.pet ?? null, now) : null;
  const left = stockLeft(item, shop);

  const doing = async (work: Promise<boolean>) => {
    setBusy(true);
    const ok = await work;
    setBusy(false);
    if (ok) onDone();
  };
  const takeOff = async (item: Outfit) => {
    setBusy(true);
    if (await wear(item, false)) setTakenOff(item.id);
    setBusy(false);
  };

  return (
    <div className="flex flex-col gap-5">
      {outfit ? (
        <PetScene world={look.scene} className="-mx-5 -mt-9 flex h-80 items-end justify-center sm:-mx-7 sm:-mt-7">
          <PetFigure stage={petState?.pet ? stageFor(petState.pet.xp) : EGG} look={look} className="mb-3 w-54" />
        </PetScene>
      ) : (
        <div className="mx-auto size-40"><ItemPicture item={item} /></div>
      )}
      <div>
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-2xl font-semibold text-balance">{item.name}</h2>
          {left !== null && <span className="mt-1.5 shrink-0 text-sm text-gold-light tabular-nums">{left ? `${left.toLocaleString("en-US")} left` : "Sold out"}</span>}
        </div>
        <p className="mt-1.5 leading-relaxed text-neutral-300">{item.description}</p>
        {item.power?.xpPercent && <p className="mt-2 text-sm font-medium text-gold-light">+{item.power.xpPercent}% XP while it&apos;s at your side</p>}
        {outfit?.slot === "spirit" && <p className="mt-3 text-sm leading-relaxed text-neutral-500">{SPIRIT_LORE}</p>}
      </div>

      {shopFailed && !shop ? (
        <Button variant="secondary" onClick={() => void refetch()}>Couldn&apos;t load the shop. Try again</Button>
      ) : !state ? (
        <Skeleton className="h-14 rounded-full" />
      ) : state.kind === "buy" ? (
        <Checkout item={item} price={priceOf(item, shop, currency, now)} onDone={onDone} />
      ) : state.kind === "claim" && outfit ? (
        <Button size="lg" variant="gold" loading={busy} onClick={() => void doing(claim(outfit))}>Claim it, you earned it</Button>
      ) : state.kind === "owned" && outfit ? (
        inTheWay
          ? <Button size="lg" loading={busy} onClick={() => void takeOff(inTheWay)}>Take off {inTheWay.name} first</Button>
          : <Button size="lg" variant={worn ? "secondary" : "primary"} loading={busy} onClick={() => void doing(wear(outfit, !worn))}>{worn ? "Take it off" : "Put it on"}</Button>
      ) : state.kind === "locked" ? (
        <div className="rounded-2xl bg-raised p-4">
          <p className="flex items-center gap-2 text-sm font-semibold"><Lock size={14} className="text-gold" /> {state.unlock.label}</p>
          <Meter value={state.unlock.progress * 100} label={state.unlock.label} className="mt-3" />
          <p className="mt-2 text-xs text-neutral-500">{Math.floor(state.unlock.progress * 100)}% of the way there</p>
        </div>
      ) : (
        <Button size="lg" variant="secondary" disabled>{state.kind === "no" ? state.reason : "You have this"}</Button>
      )}
    </div>
  );
}

/** Everything about one item: how it looks on the pet, and the way to get or wear it. */
export function ItemSheet({ item, onClose }: { item: ShopItem | null; onClose: () => void }) {
  return (
    <Sheet open={item !== null} onClose={onClose} title={item?.name ?? "Item"} hideTitle>
      {item && <ItemDetails key={item.id} item={item} onDone={onClose} />}
    </Sheet>
  );
}
