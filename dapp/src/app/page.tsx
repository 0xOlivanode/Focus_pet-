import { Landing } from "@/components/landing/Landing";
import { focusPetAbi } from "@/config/abi/focus-pet";
import { CONTRACT_ADDRESS } from "@/config/contracts";
import { celoClient } from "@/server/celo";

/** Rebuilt once a day at most, for the number of pets. */
export const revalidate = 86_400;

export default async function HomePage() {
  const pets = await celoClient.readContract({ address: CONTRACT_ADDRESS, abi: focusPetAbi, functionName: "totalUsers" }).catch(() => null);
  return <Landing pets={pets === null ? null : Number(pets)} />;
}
