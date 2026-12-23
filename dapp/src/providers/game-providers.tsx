"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { Toaster } from "react-hot-toast";
import { WagmiProvider } from "wagmi";
import { wagmiConfig } from "@/lib/wallets/config";
import { FocusTimerProvider } from "./focus-timer";
import { GameProvider } from "./game";
import { SessionProvider } from "./session";
import { TasksProvider } from "./tasks";

export function GameProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, gcTime: 5 * 60_000, retry: 2, refetchOnWindowFocus: false } },
  }));
  return (
    // SessionProvider brings the right wallet back itself.
    <WagmiProvider config={wagmiConfig} reconnectOnMount={false}>
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion="user">
          <SessionProvider>
            <TasksProvider>
              <GameProvider>
                <FocusTimerProvider>{children}</FocusTimerProvider>
              </GameProvider>
            </TasksProvider>
          </SessionProvider>
          <Toaster position="top-center" gutter={10} containerStyle={{ top: "calc(var(--header) + 0.75rem)", zIndex: 250 }} />
        </MotionConfig>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
