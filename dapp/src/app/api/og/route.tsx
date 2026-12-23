import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { getAddress, isAddress } from "viem";
import { STAGES } from "@/lib/game/stages";
import { cachedFor } from "@/server/http";
import { playerCard, type PlayerCard } from "@/server/player-card";

const SIZE = { width: 1200, height: 630 };
const asset = (name: string) => readFile(join(process.cwd(), "assets/og", name));

function Card({ pet, title, line, facts }: { pet: string; title: string; line: string; facts: PlayerCard["facts"] }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", backgroundColor: "#070404", backgroundImage: "radial-gradient(circle at 26% 50%, #7a3d16 0%, #2a1410 38%, #070404 72%)", color: "white", padding: "0 64px 0 36px" }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a picture */}
      <img src={pet} width={520} height={520} />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, marginLeft: 44 }}>
        <div style={{ display: "flex", fontSize: title.length > 12 ? 76 : 116, lineHeight: 1.02, textTransform: "uppercase", color: "#f0cda4" }}>{title}</div>
        <div style={{ display: "flex", fontSize: 34, marginTop: 20, color: "#c9c0b8" }}>{line}</div>
        <div style={{ display: "flex", marginTop: 44 }}>
          {facts.map(({ label, value }) => (
            <div key={label} style={{ display: "flex", flexDirection: "column", marginRight: 48 }}>
              <div style={{ display: "flex", fontSize: 40 }}>{value}</div>
              <div style={{ display: "flex", fontSize: 24, color: "#9a8f86" }}>{label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** GET /api/og, or /api/og?player=0x… for one player. The picture shown next to shared links. */
export async function GET(req: NextRequest) {
  const player = req.nextUrl.searchParams.get("player");
  const card = player && isAddress(player, { strict: false }) ? await playerCard(getAddress(player)).catch(() => null) : null;
  const stage = card?.stage ?? STAGES[9];
  const [font, picture] = await Promise.all([asset("Anton-Regular.ttf"), asset(`pet-${stage.level}.png`)]);
  return new ImageResponse(
    <Card
      pet={`data:image/png;base64,${picture.toString("base64")}`}
      title={card?.petName ?? "FocusPet"}
      line={card ? `${stage.name}, level ${stage.level}. Raised by ${card.owner}` : "Put your phone down. Something extraordinary grows."}
      facts={card?.facts ?? []}
    />,
    { ...SIZE, fonts: [{ name: "Anton", data: font, weight: 400 }], headers: cachedFor(card ? 600 : 86_400, 86_400) },
  );
}
