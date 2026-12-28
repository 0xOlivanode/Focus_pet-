// Other GoodDollar apps whose players can bring the wallet they already have.
import type { PartnerKind } from "./types";

interface Partner {
  name: string;
  logo: string;
  /** For a logo that is hard to see on black. */
  onWhite?: boolean;
}

/** In the order the sign-in screen shows them. */
export const PARTNERS: Record<PartnerKind, Partner> = {
  gooddrops: { name: "GoodDrops", logo: "/partners/gooddrops.svg", onWhite: true },
  blockslide: { name: "BlockSlide", logo: "/partners/blockslide.svg" },
};

export const PARTNER_KINDS = Object.keys(PARTNERS) as PartnerKind[];
