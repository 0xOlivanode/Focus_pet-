"use client";

import type { ReactNode } from "react";
import { CloudOff } from "lucide-react";
import { Page } from "@/components/layout/Page";
import { Button } from "@/components/ui/Button";
import { StatusCard } from "@/components/ui/StatusCard";
import { useVerification } from "@/hooks/useVerification";
import { VerifyScreen } from "./VerifyScreen";

/** Outside MiniPay, only people GoodDollar has verified can play. */
export function VerifiedOnly({ children, loading }: { children: ReactNode; loading: ReactNode }) {
  const { status, checkAgain, checking } = useVerification();
  if (status === "allowed") return children;
  if (status === "checking") return loading;
  if (status === "refused") return <VerifyScreen />;
  return (
    <Page>
      <StatusCard tone="error" icon={<CloudOff size={22} />} title="Couldn't check your verification" action={<Button loading={checking} onClick={() => void checkAgain()}>Try again</Button>}>
        The network didn&apos;t answer. Your pet is safe.
      </StatusCard>
    </Page>
  );
}
