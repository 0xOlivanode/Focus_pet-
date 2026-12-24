import type { Metadata } from "next";
import { LegalPage, type Clause } from "@/components/layout/LegalPage";
import { SUPPORT_EMAIL } from "@/config/env";

export const metadata: Metadata = { title: "Terms of Service" };

const CLAUSES: readonly Clause[] = [
  { title: "Agreeing to these terms", body: <p>By using FocusPet you agree to these terms. If you don&apos;t agree, please don&apos;t use it.</p> },
  { title: "What FocusPet is", body: <p>A focus timer with a virtual pet, built on the Celo blockchain. You finish timed sessions, earn XP, and your pet grows. XP, levels, badges and streaks are for fun. They aren&apos;t money and can&apos;t be exchanged for it.</p> },
  { title: "Your wallet", body: <p>You play with a wallet: MiniPay, Valora, another wallet you already have, or one that Magic makes for you when you sign in by email or Google. Keep access to it safe. Transactions on the blockchain can&apos;t be undone.</p> },
  { title: "Network fees", body: <p>In MiniPay, Valora and other wallets of your own, your wallet charges a small network fee for each action. If you sign in by email or Google, we usually pay it for you. That is a courtesy with daily limits, and we can change or stop it at any time.</p> },
  { title: "Items", body: <p>Items are digital goods recorded on the blockchain. Purchases are final and can&apos;t be refunded, except where the law says otherwise. Items have no value outside FocusPet. Limited items are limited by the contract.</p> },
  { title: "Your progress", body: <p>Your XP, levels, streaks and focus time carry on. If we ever start a new season that sets them back to zero, we&apos;ll say so in the app first. Items, shields and pet names would be kept, and so would your username once you play in the new season. Usernames of people who don&apos;t come back could then go to someone else: straight away if they hadn&apos;t played in the 30 days before it, or after two weeks if they had.</p> },
  { title: "Playing fair", body: <p>Don&apos;t fake sessions, invite yourself, run bots or look for ways around the rules. We may remove accounts that do from leaderboards and rewards.</p> },
  { title: "Invites", body: <p>You and a friend you invite each get a streak shield when they reach a 3-day streak. There is a limit to how many invites are rewarded.</p> },
  { title: "GoodDollar", body: <p>G$ comes from the GoodDollar protocol, which has its own terms. We don&apos;t control it, its value or who can claim it. On the web and in Valora you have to pass GoodDollar&apos;s face check to play, and do it again when it runs out.</p> },
  { title: "No guarantees", body: <p>FocusPet is provided as it is. Networks go down and software has bugs. As far as the law allows, we aren&apos;t liable for lost funds, wallets, items or progress.</p> },
  { title: "Changes and questions", body: <p>We may update these terms and will post the new version here with a new date. Write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with any questions.</p> },
];

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="24 December 2026" clauses={CLAUSES}>
      <p className="mt-8 rounded-2xl bg-raised p-5 text-sm leading-relaxed text-neutral-300">FocusPet is run independently by Oshioke Salaki. It is not operated by, affiliated with or endorsed by Opera Norway AS, MiniPay, or any of their subsidiaries or partners. Using MiniPay is subject to Opera&apos;s own terms.</p>
    </LegalPage>
  );
}
