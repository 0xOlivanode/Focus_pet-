import { GameProviders } from "@/providers/game-providers";

/** Everything that needs a wallet. The landing and legal pages load none of it. */
export default function GameLayout({ children }: { children: React.ReactNode }) {
  return <GameProviders>{children}</GameProviders>;
}
