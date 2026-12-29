/** The ways to play. Each one is a wagmi connector with the same id. */
export type WalletKind =
  | "minipay"
  | "magic"    // email or Google
  | "gooddrops"  // the email wallet someone already has from GoodDrops
  | "blockslide" // or from BlockSlide
  | "valora"   // inside Valora's own browser
  | "browser"  // a wallet extension, or another wallet's own browser
  | "phone";   // a wallet app, linked with a code or a tap

const KINDS: readonly unknown[] = ["minipay", "magic", "gooddrops", "blockslide", "valora", "browser", "phone"] satisfies WalletKind[];
export const isWalletKind = (id: unknown): id is WalletKind => KINDS.includes(id);

/** Apps whose players can sign in with the account they have there. See partners.ts. */
export type PartnerKind = Extract<WalletKind, "gooddrops" | "blockslide">;

/** Magic keeps these wallets, so their players never see a wallet popup. */
export type MagicKind = "magic" | PartnerKind;
export const isMagicKind = (kind: WalletKind): kind is MagicKind => kind === "magic" || kind === "gooddrops" || kind === "blockslide";

/** Only people who sign in by email or Google have their network fees paid for them. */
export const paysOwnFees = (kind: WalletKind): boolean => !isMagicKind(kind);

/**
 * MiniPay answers "Permission denied" to contract functions it doesn't know. The
 * ones FocusPet had before Season 2 go through, so its players use those.
 */
export const oldFunctionsOnly = (kind: WalletKind): boolean => kind === "minipay";

/**
 * MiniPay only accepts a transaction that comes straight from a tap, so a second
 * one can't follow by itself. Anything that takes two needs two taps.
 */
export const oneRequestPerTap = (kind: WalletKind): boolean => kind === "minipay";

/** MiniPay players hold dollars, not CELO, so their network fees come out of those. */
export const paysFeesInDollars = (kind: WalletKind): boolean => kind === "minipay";

/** MiniPay checks its own users. Everyone else has to be verified by GoodDollar. */
export const needsVerification = (kind: WalletKind): boolean => kind !== "minipay";
