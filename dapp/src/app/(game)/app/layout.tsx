import { Navbar } from "@/components/layout/Navbar";
import { PlayerGate } from "@/components/layout/PlayerGate";
import { TabBar } from "@/components/layout/TabBar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Navbar />
      <div className="pt-(--header)">
        <PlayerGate>{children}</PlayerGate>
      </div>
      <TabBar />
    </>
  );
}
