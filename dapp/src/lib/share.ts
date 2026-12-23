import { copyText } from "@/lib/notify";

/** The phone's own share menu, or a copied link where there isn't one. */
export async function share(text: string, url: string): Promise<void> {
  if (navigator.share) {
    try {
      await navigator.share({ text, url });
      return;
    } catch (error) {
      if ((error as Error).name === "AbortError") return; // closed the menu
    }
  }
  await copyText(`${text} ${url}`, "Copied, ready to paste");
}
