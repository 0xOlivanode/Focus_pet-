/** The three ways to play. Each one is a wagmi connector with the same id. */
export type WalletKind = "minipay" | "magic" | "valora";

export const isWalletKind = (id: unknown): id is WalletKind =>
  id === "minipay" || id === "magic" || id === "valora";
