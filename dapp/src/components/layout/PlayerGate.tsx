"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { WifiOff } from "lucide-react";
import { SignInScreen } from "@/components/sign-in/SignInScreen";
import { VerifiedOnly } from "@/components/verification/VerifiedOnly";
import { HomeSkeleton } from "@/components/home/HomeSkeleton";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusCard } from "@/components/ui/StatusCard";
import { useSession } from "@/providers/session";
import { isOpenPage } from "./navigation";
import { Page } from "./Page";

/** Shows a page once we know who is playing and that they may, or asks for what is missing. */
export function PlayerGate({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { status, retry } = useSession();

  if (isOpenPage(path)) return children;
  const loading = path === "/app" ? <HomeSkeleton /> : (
    <Page>
      <Skeleton className="mb-8 h-10 w-48" />
      <div className="grid gap-4 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-44" />)}</div>
    </Page>
  );
  if (status === "signed-in") return <VerifiedOnly loading={loading}>{children}</VerifiedOnly>;
  if (status === "signed-out") return <SignInScreen />;
  if (status === "failed") {
    return (
      <Page>
        <StatusCard tone="error" icon={<WifiOff size={22} />} title="Couldn't reach your MiniPay wallet" action={<Button onClick={retry}>Try again</Button>}>
          Check your internet connection, then try again. Your pet is safe.
        </StatusCard>
      </Page>
    );
  }
  return loading;
}
