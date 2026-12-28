// Email and Google sign-in through magic.link. Magic makes each person a wallet
// of their own; they never see a wallet popup or a recovery phrase.
//
// Magic's code is about as big as the rest of the app, so it is only loaded for
// people who use it: on the sign-in screen, or when their session is restored.
import { createConnector } from "wagmi";
import { getAddress, type Address, type EIP1193Provider } from "viem";
import { celo } from "viem/chains";
import { BLOCKSLIDE_MAGIC_KEY, GOODDROPS_MAGIC_KEY, MAGIC_KEY } from "@/config/env";
import { CELO_RPCS } from "@/config/rpc";
import { PlayerError } from "@/lib/errors";
import { signedInWith } from "./session-hint";
import type { MagicKind } from "./types";

const KEYS: Record<MagicKind, string | null> = { magic: MAGIC_KEY, gooddrops: GOODDROPS_MAGIC_KEY, blockslide: BLOCKSLIDE_MAGIC_KEY };

/** Google only accepts an exact address, so everyone comes back to this page. */
export const GOOGLE_CALLBACK_PATH = "/auth/callback";

async function createMagic(key: string) {
  const [{ Magic }, { OAuthExtension }] = await Promise.all([import("magic-sdk"), import("@magic-ext/oauth2")]);
  return new Magic(key, {
    network: { rpcUrl: CELO_RPCS[0], chainId: celo.id },
    extensions: [new OAuthExtension()],
    deferPreload: true,
  });
}
type MagicSdk = Awaited<ReturnType<typeof createMagic>>;

const loading: Partial<Record<MagicKind, Promise<MagicSdk>>> = {};

/** One shared instance for each app: a second one wouldn't see its session. */
export function getMagic(kind: MagicKind = "magic"): Promise<MagicSdk> {
  const key = KEYS[kind];
  if (!key) return Promise.reject(new PlayerError("unknown", "Email sign-in isn't available right now."));
  return (loading[kind] ??= createMagic(key).catch((error) => {
    delete loading[kind]; // so the next tap can try the download again
    throw error;
  }));
}

/** Load Magic ahead of time, so the first tap is instant. */
export function warmUpMagic(kind: MagicKind = "magic"): void {
  if (!KEYS[kind]) return;
  getMagic(kind).then((magic) => magic.preload()).catch(() => {});
}

export type EmailStep =
  | "code-sent"
  | "wrong-code"
  | "code-expired"
  | "too-many-tries"
  | "wait"          // too many codes asked for
  | "check-email"   // a new device: Magic emailed a link to approve it
  | "link-expired";

export interface EmailSignIn {
  submitCode: (code: string) => void;
  cancel: () => void;
  /** Settles when the player is signed in, or it can't be finished. */
  done: Promise<void>;
}

/** Email the player a 6-digit code. The app's own screens ask for it. */
export async function startEmailSignIn(kind: MagicKind, email: string, onStep: (step: EmailStep) => void): Promise<EmailSignIn> {
  const magic = await getMagic(kind);
  const login = magic.auth.loginWithEmailOTP({ email, showUI: false, deviceCheckUI: false });
  login
    .on("email-otp-sent", () => onStep("code-sent"))
    .on("invalid-email-otp", () => onStep("wrong-code"))
    .on("expired-email-otp", () => onStep("code-expired"))
    .on("max-attempts-reached", () => onStep("too-many-tries"))
    .on("login-throttled", () => onStep("wait"))
    .on("device-needs-approval", () => onStep("check-email"))
    .on("device-verification-email-sent", () => onStep("check-email"))
    .on("device-verification-link-expired", () => onStep("link-expired"));
  const done = new Promise<void>((resolve, reject) => {
    login.on("done", () => resolve()).on("error", reject);
  });
  done.catch(() => {}); // whoever awaits it handles it; cancelling isn't a crash
  return {
    submitCode: (code) => login.emit("verify-email-otp", code),
    cancel: () => login.emit("cancel"),
    done,
  };
}

export async function startGoogleSignIn(): Promise<void> {
  const magic = await getMagic();
  await magic.oauth2.loginWithRedirect({
    provider: "google",
    redirectURI: window.location.origin + GOOGLE_CALLBACK_PATH,
  });
}

/** Finish a Google sign-in from the query string Google came back with. */
export async function finishGoogleSignIn(search: string): Promise<void> {
  const magic = await getMagic();
  if (await magic.user.isLoggedIn().catch(() => false)) return;
  try {
    await magic.oauth2.getRedirectResult({ optionalQueryString: search });
  } catch (error) {
    // Reloading this page redeems a used code. That's fine if it worked before.
    if (!(await magic.user.isLoggedIn().catch(() => false))) throw error;
  }
}

/** Hands Magic's session to wagmi. Signing in itself happens before, in the app's own screens. */
export function magicConnector(kind: MagicKind, name: string) {
  const inUse = () => kind in loading || signedInWith() === kind;
  const accounts = async (): Promise<readonly Address[]> => {
    const magic = await getMagic(kind);
    const list = (await magic.rpcProvider.request({ method: "eth_accounts" })) as string[];
    return list.map((a) => getAddress(a));
  };

  return createConnector((config) => ({
    id: kind,
    name,
    type: "magic",
    async connect() {
      const magic = await getMagic(kind);
      if (!(await magic.user.isLoggedIn())) throw new PlayerError("cancelled", "Sign in to continue.");
      // wagmi's types vary with an option (withCapabilities) this app doesn't use.
      return { accounts: (await accounts()) as never, chainId: celo.id };
    },
    async disconnect() {
      if (!inUse()) return;
      const magic = await getMagic(kind);
      await magic.user.logout();
    },
    getAccounts: accounts,
    async getChainId() {
      return celo.id;
    },
    async getProvider() {
      return inUse() ? ((await getMagic(kind)).rpcProvider as unknown as EIP1193Provider) : undefined;
    },
    async isAuthorized() {
      if (!KEYS[kind] || !inUse()) return false;
      return (await getMagic(kind)).user.isLoggedIn().catch(() => false);
    },
    onAccountsChanged() {},
    onChainChanged() {},
    onDisconnect() {
      config.emitter.emit("disconnect");
    },
  }));
}
