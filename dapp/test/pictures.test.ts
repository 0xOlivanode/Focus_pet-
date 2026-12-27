import { describe, expect, it } from "vitest";
import { retryUrl } from "@/lib/pictures";

describe("trying a picture again", () => {
  const ours = "https://app.focus-pet.xyz";
  it("uses a new address each time", () => {
    expect(retryUrl(`${ours}/badges/flame.webp`, 1, ours)).toBe(`${ours}/badges/flame.webp?retry=1`);
    expect(retryUrl(`${ours}/badges/flame.webp?retry=1`, 2, ours)).toBe(`${ours}/badges/flame.webp?retry=2`);
  });
  it("leaves other pictures alone", () => {
    expect(retryUrl("https://elsewhere.example/a.png", 1, ours)).toBeNull();
    expect(retryUrl("data:image/png;base64,AAAA", 1, ours)).toBeNull();
    expect(retryUrl("", 1, ours)).toBeNull();
  });
});
