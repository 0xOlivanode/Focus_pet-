import type { Metadata } from "next";
import { LegalPage, type Clause } from "@/components/layout/LegalPage";
import { SUPPORT_EMAIL } from "@/config/env";

export const metadata: Metadata = { title: "Privacy Policy" };

const CLAUSES: readonly Clause[] = [
  { title: "In short", body: <p>We collect what the app needs to work and nothing more. We don&apos;t sell your data, and there are no ads or trackers.</p> },
  {
    title: "What is public",
    body: <p>FocusPet runs on the Celo blockchain. Your wallet address, focus sessions (how long and when), XP, streaks, purchases, username and pet name are written there. Anyone can see them, and nobody, including us, can erase them. Don&apos;t use your real name as a username if you&apos;d rather not be recognised.</p>,
  },
  {
    title: "What we keep on our servers",
    body: (
      <ul>
        <li>Your wallet address and how you signed in (MiniPay, Valora, another wallet, or email and Google).</li>
        <li>Who invited you, if you came through an invite link.</li>
        <li>If you switch notifications on, the address your browser gives us to send them to.</li>
        <li>When we pay a network fee for you: your wallet address, the amount, and a scrambled form of your IP address that can&apos;t be read back. We use it to stop abuse and delete it after about 30 days.</li>
      </ul>
    ),
  },
  {
    title: "What you're focusing on",
    body: <p>You can say what a session is for, such as Study or Work. Your own totals stay on your device. Our server adds the session to a total for everyone together (for example, &quot;320 hours of Study today&quot;) without noting who it came from. We may share those totals with partners such as schools and productivity apps. They never contain names, wallet addresses or anything else about one person.</p>,
  },
  {
    title: "Companies that help us",
    body: (
      <ul>
        <li>Magic signs you in by email or Google and looks after that wallet. Magic receives your email address. We don&apos;t store it. If you continue with GoodDrops or BlockSlide, you sign in to the wallet Magic keeps for you there.</li>
        <li>GoodDollar checks that you&apos;re a real person before you play on the web or in Valora. That happens on its own site, with your camera. We only learn whether your wallet is verified. We never see your face.</li>
        <li>MiniPay, Valora and other wallets have their own privacy policies. WalletConnect links the web app to wallet apps.</li>
        <li>Vercel hosts the app, Supabase our database and Upstash the &quot;session complete&quot; reminders. Goldsky and public Celo nodes read public blockchain data for us.</li>
      </ul>
    ),
  },
  { title: "Children", body: <p>FocusPet isn&apos;t meant for children under 13. If you&apos;re under 18, ask a parent or guardian before you use it or buy anything.</p> },
  { title: "Your choices", body: <p>You can switch notifications off and sign out in your account at any time. Write to us to see or delete what we keep on our servers. What is on the blockchain stays there.</p> },
  { title: "Changes and questions", body: <p>We&apos;ll post any changes here with a new date. Write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> about anything on this page.</p> },
];

export default function PrivacyPage() {
  return <LegalPage title="Privacy Policy" updated="23 December 2026" clauses={CLAUSES} />;
}
