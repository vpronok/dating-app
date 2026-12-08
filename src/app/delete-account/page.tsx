import Link from "next/link"
import { LegalPageShell } from "@/components/LegalPageShell"

export const metadata = {
  title: "Delete Your Account — SparkLovo",
}

export default function DeleteAccountPage() {
  return (
    <LegalPageShell title="Delete Your SparkLovo Account" updated="December 2026">
      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">How to Delete Your Account Immediately</h2>
        <p>You can permanently delete your SparkLovo account directly from the web or Android app:</p>
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>Sign in to your SparkLovo account.</li>
          <li>Open <strong>Settings</strong> (on web: <Link href="/settings" className="font-semibold text-pink-600 underline">/settings</Link>; on Android: Profile → Settings).</li>
          <li>Scroll to the <strong>Delete Account</strong> section, confirm your password, and tap <strong>Delete my account</strong>.</li>
        </ol>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">What Data Is Deleted</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Your user account, login credentials, and active mobile/web sessions.</li>
          <li>Your profile information, photos, verification requests, and discovery preferences.</li>
          <li>Your swipes, matches, chat conversations, and push notification device tokens.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">What May Be Retained Briefly</h2>
        <p>
          Anonymized or legally required payment audit records (e.g. M-Pesa, Paystack, or Google
          Play transaction IDs) and safety reports may be retained only as required by financial
          compliance and fraud-prevention laws.
        </p>
      </section>
    </LegalPageShell>
  )
}
