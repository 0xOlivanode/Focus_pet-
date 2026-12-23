"use client";

import { useState } from "react";
import { encodeFunctionData, formatUnits } from "viem";
import { publicClient, walletClientFromProvider } from "@/lib/chain";
import {
  FOCUSPET_ADDRESS, FOCUSPET_ABI,
  USDT_ADDRESS, GDOLLAR_ADDRESS, ERC20_ABI,
} from "@/config/contracts";

type TxStatus = "pending" | "success" | "skipped" | "error" | "idle";

interface Step {
  label: string;
  status: TxStatus;
  hash?: `0x${string}`;
  error?: string;
}

interface PetData {
  petName: string;
  username: string;
  xp: bigint;
  health: bigint;
  streak: bigint;
  hasPet: boolean;
}

interface Props {
  address: `0x${string}`;
  miniPayAddress: `0x${string}`;
  usdtBalance: bigint;
  gBalance: bigint;
  pet: PetData;
  getProvider: () => Promise<any>;
}

export function ExecuteStep({ address, miniPayAddress, usdtBalance, gBalance, pet, getProvider }: Props) {
  const [steps, setSteps] = useState<Step[]>([
    { label: "Migrate pet data",    status: pet.hasPet ? "idle" : "skipped" },
    { label: "Transfer USDT",       status: usdtBalance > BigInt(0) ? "idle" : "skipped" },
    { label: "Transfer G$",         status: gBalance > BigInt(0) ? "idle" : "skipped" },
  ]);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);

  function setStep(i: number, update: Partial<Step>) {
    setSteps(prev => prev.map((s, idx) => idx === i ? { ...s, ...update } : s));
  }

  /** What each step sends, in the order of `steps`. */
  const calls = [
    // Moving a pet copies its names and every item it owns, so it needs plenty of gas.
    { to: FOCUSPET_ADDRESS, data: encodeFunctionData({ abi: FOCUSPET_ABI, functionName: "migratePet", args: [miniPayAddress] }), gas: BigInt(900_000) },
    { to: USDT_ADDRESS, data: encodeFunctionData({ abi: ERC20_ABI, functionName: "transfer", args: [miniPayAddress, usdtBalance] }), gas: BigInt(150_000) },
    { to: GDOLLAR_ADDRESS, data: encodeFunctionData({ abi: ERC20_ABI, functionName: "transfer", args: [miniPayAddress, gBalance] }), gas: BigInt(400_000) },
  ];

  /** True once the network has confirmed it, false if it was rejected there. */
  async function isConfirmed(hash: `0x${string}`): Promise<boolean> {
    const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 90_000 });
    return receipt.status === "success";
  }

  async function run() {
    setRunning(true);
    let current = 0;
    try {
      const wc = walletClientFromProvider(await getProvider(), address);
      for (; current < calls.length; current++) {
        const { status, hash: sent } = steps[current];
        if (status === "success" || status === "skipped") continue;
        setStep(current, { status: "pending", error: undefined });
        // Sent on an earlier try, but we never heard back? Ask again before sending twice.
        if (sent && await isConfirmed(sent)) {
          setStep(current, { status: "success" });
          continue;
        }
        const hash = await wc.sendTransaction(calls[current]);
        setStep(current, { hash });
        if (!(await isConfirmed(hash))) throw new Error("The network rejected this step. Nothing was moved.");
        setStep(current, { status: "success" });
      }
      setDone(true);
    } catch (e: any) {
      setStep(current, { status: "error", error: e?.shortMessage ?? e?.message ?? "Failed" });
    } finally {
      setRunning(false);
    }
  }

  function statusIcon(s: TxStatus) {
    if (s === "idle")    return <div className="w-5 h-5 rounded-full border border-neutral-600" />;
    if (s === "pending") return <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />;
    if (s === "success") return <span className="text-green-400">✓</span>;
    if (s === "skipped") return <span className="text-neutral-500">—</span>;
    if (s === "error")   return <span className="text-red-400">✗</span>;
  }

  if (done) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="text-5xl">🎉</div>
        <h2 className="text-xl font-bold">Migration complete!</h2>
        <p className="text-neutral-400 text-sm max-w-xs">
          Open MiniPay and load FocusPet — your pet and funds are waiting at<br />
          <span className="font-mono text-xs text-white">{miniPayAddress.slice(0,8)}…{miniPayAddress.slice(-6)}</span>
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 w-full max-w-xs">
      <div>
        <h2 className="text-xl font-bold mb-1">Migrate to MiniPay</h2>
        <p className="text-neutral-400 text-xs font-mono">→ {miniPayAddress.slice(0,8)}…{miniPayAddress.slice(-6)}</p>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl divide-y divide-neutral-800">
        {steps.map((step, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <div className="w-5 flex items-center justify-center shrink-0">
              {statusIcon(step.status)}
            </div>
            <div className="flex-1 min-w-0">
              <p className={`text-sm ${step.status === "skipped" ? "text-neutral-500" : "text-white"}`}>
                {step.label}
              </p>
              {step.hash && (
                <a
                  href={`https://celoscan.io/tx/${step.hash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-blue-400 hover:underline font-mono"
                >
                  {step.hash.slice(0, 10)}…
                </a>
              )}
              {step.error && <p className="text-xs text-red-400 truncate">{step.error}</p>}
            </div>
          </div>
        ))}
      </div>

      {/* Summary */}
      {steps.some(s => s.status === "error") && (
        <p className="text-red-400 text-xs text-center">
          A step failed. Check the error and try again — completed steps won&apos;t repeat.
        </p>
      )}

      <button
        onClick={run}
        disabled={running || steps.every(s => s.status === "success" || s.status === "skipped")}
        className="w-full bg-white text-black font-semibold py-3 rounded-xl hover:bg-neutral-200 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {running ? "Signing transactions…" : steps.some(s => s.status === "error") ? "Retry" : "Run migration"}
      </button>
    </div>
  );
}
