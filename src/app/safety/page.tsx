import { LegalPageShell } from "@/components/LegalPageShell"

export const metadata = {
  title: "Community & Child Safety Standards — SparkLovo",
}

export default function SafetyPage() {
  return (
    <LegalPageShell title="Community & Child Safety Standards" updated="December 2026">
      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">1. Zero Tolerance for CSAE & Underage Use</h2>
        <p>
          SparkLovo is strictly for adults aged 18 and older. We maintain a zero-tolerance policy
          against Child Sexual Abuse and Exploitation (CSAE), Child Sexual Abuse Material (CSAM),
          grooming, or any form of underage participation.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Date of birth checks block registration and profile creation for anyone under 18.</li>
          <li>Suspected underage accounts or CSAE violations are immediately suspended and escalated to relevant authorities (such as NCMEC and local law enforcement).</li>
          <li>Every chat and profile includes one-tap <strong>Report</strong> and <strong>Block</strong> tools reviewed by our moderation team.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">2. Profile Verification & Photo Moderation</h2>
        <p>
          Members can verify their identity through selfie verification reviewed by SparkLovo
          moderators. Verified profiles display a blue verification badge across Discover, Matches,
          and Chat.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">3. Safe Dating Tips</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Keep early conversations inside SparkLovo before sharing personal phone numbers or home addresses.</li>
          <li>Never send money, M-Pesa transfers, or financial information to someone you haven&apos;t met in person.</li>
          <li>Meet in a public place for first dates and let a trusted friend know your plans.</li>
          <li>Use the <strong>Block</strong> and <strong>Report</strong> buttons immediately if someone makes you uncomfortable.</li>
        </ul>
      </section>
    </LegalPageShell>
  )
}
