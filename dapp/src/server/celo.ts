import "server-only";
import { createPublicClient, fallback, http } from "viem";
import { celo } from "viem/chains";
import { CELO_RPCS } from "@/config/rpc";

/** For reading the contract on the server. */
export const celoClient = createPublicClient({
  chain: celo,
  transport: fallback([process.env.CELO_RPC_URL?.trim(), ...CELO_RPCS].filter((url) => !!url).map((url) => http(url, { timeout: 8_000, retryCount: 1 }))),
  batch: { multicall: true },
});
