/**
 * Free public Celo nodes, best first: Celo's own, then a backup. Both take the
 * grouped requests this app sends, which several other free nodes refuse.
 */
export const CELO_RPCS = ["https://forno.celo.org", "https://celo-rpc.publicnode.com"] as const;
