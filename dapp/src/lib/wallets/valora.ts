// Valora's own browser, and the link that opens Valora's connect screen.
// Connecting itself goes over WalletConnect: see walletconnect.ts.

/** The link that opens Valora on its connect screen. */
export const valoraPairingLink = (uri: string) => `celo://wallet/wc?uri=${encodeURIComponent(uri)}`;

const SOCIAL_APPS = /Instagram|FBAN|FBAV|FB_IAB|FBIOS|Messenger|TikTok|musical_ly|BytedanceWebview|Twitter|Telegram|Snapchat|LinkedInApp|\bLine\//i;

/**
 * Whether this looks like Valora's own browser. Valora doesn't say so, but its
 * user agent is a plain in-app one with nothing added, unlike Safari, Chrome,
 * social apps and other wallets.
 */
export function isValoraBrowser(): boolean {
  if (typeof window === "undefined" || (window as { ethereum?: unknown }).ethereum) return false;
  if ((navigator as { standalone?: boolean }).standalone) return false;
  const ua = navigator.userAgent;
  if (SOCIAL_APPS.test(ua)) return false;
  const ios = /\((iPhone|iPod|iPad)/.test(ua) && /\(KHTML, like Gecko\) Mobile\/\w+\s*$/.test(ua);
  const android = /;\s*wv\)/.test(ua) && /Version\/[\d.]+ Chrome\/[\d.]+ (Mobile )?Safari\/[\d.]+\s*$/.test(ua);
  return ios || android;
}
