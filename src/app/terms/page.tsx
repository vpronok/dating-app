import { LegalPageShell } from "@/components/LegalPageShell"

export const metadata = {
  title: "Terms of Service — SparkLovo",
}

export default function TermsPage() {
  return (
    <LegalPageShell title="Terms of Service" updated="December 2026">
      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">1. Eligibility (18+ Only)</h2>
        <p>
          You must be at least 18 years old to create an account or use SparkLovo. By registering, you
          confirm that you are 18 or older and legally permitted to use dating services in your
          jurisdiction.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">2. Community Conduct</h2>
        <p>You agree not to:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Impersonate another person or upload photos you do not have rights to use.</li>
          <li>Harass, threaten, scam, solicit money from, or abuse other members.</li>
          <li>Post illegal, sexually explicit, hateful, or spam content.</li>
          <li>Attempt to circumvent platform rate limits, messaging rules, or security controls.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">3. Coins, Boosts & Premium Subscriptions</h2>
        <p>
          SparkLovo provides free discovery, matching, and an account-wide starter allowance of free
          messages. Additional messages, Super Likes, Profile Boosts, and optional Monthly Premium
          subscriptions are available via digital coins or subscription checkout. Digital coins and
          consumables (Super Likes and Boosts) are non-refundable once delivered or used, except
          where required by applicable law or Google Play / payment provider policies.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">4. Moderation & Account Suspension</h2>
        <p>
          We reserve the right to review reported profiles and photos and to suspend or terminate
          accounts that violate these Terms or our Community Safety Standards without prior notice.
        </p>
      </section>
    </LegalPageShell>
  )
}
