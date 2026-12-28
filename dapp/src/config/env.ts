// Public settings, read in one place. Next inlines NEXT_PUBLIC_* only when the
// full name is written out, so don't look these up dynamically.
import { isAddress, type Address } from "viem";

const forwarder = process.env.NEXT_PUBLIC_FORWARDER_ADDRESS?.trim();

/** FocusForwarder. Unset until the upgraded contracts are live. */
export const FORWARDER_ADDRESS: Address | null = forwarder && isAddress(forwarder) ? forwarder : null;

/**
 * Whether players can act without paying network fees. Without it, MiniPay
 * players use ordinary transactions and web sign-in stays closed, because
 * those players would have no way to pay.
 */
export const GASLESS = FORWARDER_ADDRESS !== null;

export const MAGIC_KEY = process.env.NEXT_PUBLIC_MAGIC_PUBLISHABLE_KEY?.trim() || null;
/**
 * Our partners' own Magic apps. A Magic wallet belongs to the app that made it, so
 * their players sign in through theirs and keep the wallet they verified.
 * Publishable keys are public: these are in the partners' own pages. They only work
 * from addresses on each partner's list of allowed domains.
 */
export const GOODDROPS_MAGIC_KEY = "pk_live_3A8445F456BBC2A6";
export const BLOCKSLIDE_MAGIC_KEY = "pk_live_F56CD48EFEE435B1";
export const WALLETCONNECT_PROJECT_ID = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim() || null;

const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "") ?? "";
/** Where the landing page's buttons lead. A path in local development. */
export const APP_LINK = appUrl || "/app";
/** The app's full address, for links people share. */
export const APP_URL = /^https?:\/\//.test(appUrl) ? appUrl : "https://app.focus-pet.xyz";
export const SUPPORT_EMAIL = "salaki1902@gmail.com";
