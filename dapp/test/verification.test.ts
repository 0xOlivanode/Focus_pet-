import { decompressFromEncodedURIComponent } from "lz-string";
import { encodeFunctionData, getAddress, parseAbi, verifyMessage, zeroAddress, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";
import { focusForwarderAbi } from "@/config/abi/focus-forwarder";
import { faceCheckLink, faceCheckResult } from "@/lib/verification/face-check";
import { readAnswers } from "@/lib/verification/identity";
import { needsVerification, paysOwnFees } from "@/lib/wallets/types";
import { parseRelayRequest } from "@/server/gas/validate";

const ME = "0x00000000000000000000000000000000000000Aa";
const OTHER = "0x00000000000000000000000000000000000000bB";
const DAY = 86_400;
const NOW = 1_800_000_000;
const answers = { root: zeroAddress, linkedTo: zeroAddress, dateAuthenticated: 0n, status: 0, authCount: 0, lasts: [30, 180] } as const;

describe("GoodDollar's answer", () => {
  it("tells apart the people who never did it and the ones whose check ran out", () => {
    expect(readAnswers(answers, NOW).state).toBe("never");
    expect(readAnswers({ ...answers, dateAuthenticated: BigInt(NOW - 40 * DAY), status: 1 }, NOW).state).toBe("ended");
    expect(readAnswers({ ...answers, status: 255 }, NOW).state).toBe("blocked");
  });
  it("knows when a check runs out", () => {
    const checked = { ...answers, root: ME, dateAuthenticated: BigInt(NOW - DAY), status: 1 } as const;
    expect(readAnswers(checked, NOW)).toEqual({ state: "verified", until: NOW + 29 * DAY, linked: false });
    expect(readAnswers({ ...checked, authCount: 7 }, NOW).until).toBe(NOW + 179 * DAY);
  });
  it("gives older checks the longest time, as GoodDollar does", () => {
    const old = 1_772_697_573;
    expect(readAnswers({ ...answers, root: ME, dateAuthenticated: BigInt(old) }, old + 100 * DAY).until).toBe(old + 180 * DAY);
  });
  it("trusts the contract over our own sums", () => {
    expect(readAnswers({ ...answers, root: ME, dateAuthenticated: BigInt(NOW - 99 * DAY) }, NOW)).toEqual({ state: "verified", until: null, linked: false });
    expect(readAnswers({ ...answers, root: ME, dateAuthenticated: BigInt(NOW), lasts: [] }, NOW).state).toBe("verified");
  });
  it("sees a wallet that is linked to another one", () => {
    expect(readAnswers({ ...answers, root: OTHER, linkedTo: OTHER, dateAuthenticated: BigInt(NOW) }, NOW)).toMatchObject({ state: "verified", linked: true });
    expect(readAnswers({ ...answers, linkedTo: OTHER, dateAuthenticated: 5n }, NOW)).toMatchObject({ state: "ended", linked: true });
  });
});

describe("the face check link", () => {
  it("carries the player's own signature and the way back", async () => {
    const account = privateKeyToAccount(generatePrivateKey());
    const link = new URL(await faceCheckLink({ player: account.address, signMessage: (message) => account.signMessage({ message }) }, "https://app.focus-pet.xyz/app"));
    const sent = JSON.parse(decompressFromEncodedURIComponent(link.searchParams.get("lz")!)!);
    expect(link.origin).toBe("https://goodid.gooddollar.org");
    expect(sent).toMatchObject({ account: account.address, chain: 42220, rdu: "https://app.focus-pet.xyz/app" });
    const message = `Sign this message to request verifying your account ${account.address} and to create your own secret unique identifier for your anonymized record.\nYou can use this identifier in the future to delete this anonymized record.\nWARNING: do not sign this message unless you trust the website/application requesting this signature.`;
    expect(await verifyMessage({ address: account.address, message, signature: sent.fvsig })).toBe(true);
  });
  it("reads how it went", () => {
    expect(faceCheckResult("?isVerified=true&x=1")).toBe(true);
    expect(faceCheckResult("?isVerified=false")).toBe(false);
    expect(faceCheckResult("")).toBeNull();
  });
});

describe("who has to be verified", () => {
  it("everyone outside MiniPay", () => {
    expect(needsVerification("minipay")).toBe(false);
    for (const kind of ["magic", "gooddrops", "blockslide", "valora", "browser", "phone"] as const) expect(needsVerification(kind)).toBe(true);
    for (const kind of ["magic", "gooddrops", "blockslide"] as const) expect(paysOwnFees(kind)).toBe(false);
  });
  it("the gas server asks for every free action, except signing out lost devices", () => {
    const calls = parseAbi(["function focusSession(uint256 minutes_)", "function revokeKeys()"]);
    const act = (data: Hex) => encodeFunctionData({ abi: focusForwarderAbi, functionName: "act", args: [{ player: getAddress(ME.toLowerCase()), key: getAddress(OTHER.toLowerCase()), deadline: 1, data, signature: "0x00" }] });
    expect(parseRelayRequest({ data: act(encodeFunctionData({ abi: calls, functionName: "focusSession", args: [25n] })) }).needsVerified).toBe(true);
    expect(parseRelayRequest({ data: act(encodeFunctionData({ abi: calls, functionName: "revokeKeys" })) }).needsVerified).toBe(false);
  });
});
