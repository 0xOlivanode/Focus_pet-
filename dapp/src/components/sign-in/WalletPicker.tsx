"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowLeft, ChevronRight, Copy, QrCode as QrIcon, Smartphone, Wallet } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { QrCode } from "@/components/ui/QrCode";
import { Spinner } from "@/components/ui/Spinner";
import { WALLETCONNECT_PROJECT_ID } from "@/config/env";
import { usePairing } from "@/hooks/usePairing";
import { toPlayerError } from "@/lib/errors";
import { copyText, notify } from "@/lib/notify";
import { browserWallets, chooseBrowserWallet, type BrowserWallet } from "@/lib/wallets/browser-wallets";
import { valoraPairingLink } from "@/lib/wallets/valora";
import { useSession } from "@/providers/session";

const ROW = "flex min-h-16 w-full items-center gap-4 rounded-2xl border border-line bg-surface px-4 text-left transition hover:border-neutral-600 active:scale-[0.99] disabled:opacity-50";

function RowBody({ icon, title, hint, end }: { icon: ReactNode; title: string; hint?: string; end?: ReactNode }) {
  return (
    <>
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-raised text-gold-light">{icon}</span>
      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{title}</span>{hint && <span className="block text-xs text-neutral-500">{hint}</span>}</span>
      <span className="text-neutral-500">{end ?? <ChevronRight size={18} />}</span>
    </>
  );
}

const BackButton = ({ onBack }: { onBack: () => void }) => (
  <Button variant="ghost" size="sm" className="mt-4" icon={<ArrowLeft size={15} />} onClick={onBack}>Use another way</Button>
);

/** Wallet apps that open on their connect screen from a link. */
const APPS = [
  { name: "Valora", link: valoraPairingLink },
  { name: "MetaMask", link: (uri: string) => `https://metamask.app.link/wc?uri=${encodeURIComponent(uri)}` },
  { name: "Another wallet", link: (uri: string) => uri },
] as const;

/** A code to scan from a computer, or the wallet apps to open on a phone. */
function PhoneWallet({ onBack }: { onBack: () => void }) {
  const { uri, problem, retry } = usePairing("phone", "your wallet");
  if (problem) {
    return (
      <div className="flex flex-col items-center text-center">
        <h1 className="text-2xl font-medium">Not connected yet</h1>
        <p role="status" className="mt-2 mb-6 max-w-xs text-sm leading-relaxed text-neutral-400 text-balance">{problem}</p>
        <Button className="w-full max-w-xs" onClick={retry}>Try again</Button>
        <BackButton onBack={onBack} />
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center text-center">
      <h1 className="text-2xl font-medium">Connect your wallet app</h1>
      <p className="mt-2 max-w-xs text-sm leading-relaxed text-neutral-400 text-balance">
        <span className="hidden md:inline">Scan this with Valora, MetaMask or another wallet that supports Celo.</span>
        <span className="md:hidden">Pick your wallet, say yes there, then come back here.</span>
      </p>
      <div className="mt-6 hidden size-60 items-center justify-center rounded-3xl bg-white p-4 md:flex">
        {uri ? <QrCode value={uri} label="A code to scan with your wallet app" /> : <Spinner className="size-6 text-black" />}
      </div>
      <div className="mt-6 grid w-full gap-2.5 md:hidden">
        {APPS.map(({ name, link }) => uri
          ? <a key={name} href={link(uri)} className={ROW}><RowBody icon={<Smartphone size={18} />} title={name} /></a>
          : <button key={name} type="button" disabled className={ROW}><RowBody icon={<Smartphone size={18} />} title={name} end={<Spinner className="size-4" />} /></button>)}
      </div>
      <p role="status" className="mt-5 text-sm text-neutral-500">{uri ? "Waiting for your wallet…" : "Getting ready…"}</p>
      {uri && <Button variant="ghost" size="sm" className="mt-1" icon={<Copy size={14} />} onClick={() => copyText(uri, "Code copied")}>Copy the code</Button>}
      <BackButton onBack={onBack} />
    </div>
  );
}

/** For people who already have a wallet and want to play with it. */
export function WalletPicker({ onBack }: { onBack: () => void }) {
  const { signIn } = useSession();
  const wallets = useSyncExternalStore(browserWallets.subscribe, browserWallets.read, browserWallets.onServer);
  const [asking, setAsking] = useState<string | null>(null);
  const [viaPhone, setViaPhone] = useState(false);
  if (viaPhone) return <PhoneWallet onBack={() => setViaPhone(false)} />;

  const connect = async (wallet: BrowserWallet) => {
    setAsking(wallet.id);
    chooseBrowserWallet(wallet);
    try {
      await signIn("browser");
    } catch (error) {
      notify.problem(toPlayerError(error), `Couldn't connect ${wallet.name}`);
      setAsking(null);
    }
  };

  return (
    <div className="flex flex-col items-center text-center">
      <h1 className="text-2xl font-medium">Use your own wallet</h1>
      <p className="mt-2 max-w-xs text-sm leading-relaxed text-neutral-400 text-balance">You&apos;ll confirm each step in your wallet and pay its small network fee, so keep a little CELO in it.</p>
      <div className="mt-7 grid w-full gap-2.5">
        {wallets.map((wallet) => (
          <button key={wallet.id} type="button" className={ROW} disabled={asking !== null} onClick={() => void connect(wallet)}>
            <RowBody
              // eslint-disable-next-line @next/next/no-img-element -- a small picture the wallet brings itself
              icon={wallet.icon ? <img src={wallet.icon} alt="" className="size-full object-contain" /> : <Wallet size={18} />}
              title={wallet.name}
              hint={asking === wallet.id ? "Say yes in your wallet" : "In this browser"}
              end={asking === wallet.id ? <Spinner className="size-4" /> : undefined}
            />
          </button>
        ))}
        {WALLETCONNECT_PROJECT_ID && (
          <button type="button" className={ROW} disabled={asking !== null} onClick={() => setViaPhone(true)}>
            <span className="contents md:hidden"><RowBody icon={<Smartphone size={18} />} title="A wallet app" hint="Valora, MetaMask and others" /></span>
            <span className="hidden md:contents"><RowBody icon={<QrIcon size={18} />} title="A wallet on your phone" hint="Scan a code to connect" /></span>
          </button>
        )}
      </div>
      <BackButton onBack={onBack} />
    </div>
  );
}
