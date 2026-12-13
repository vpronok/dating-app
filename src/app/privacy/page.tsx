import { LegalPageShell } from "@/components/LegalPageShell"

export const metadata = {
  title: "Privacy Policy — SparkLovo",
}

export default function PrivacyPage() {
  return (
    <LegalPageShell title="Privacy Policy" updated="December 2026">
      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">1. Information We Collect</h2>
        <p>
          When you create a SparkLovo account, we collect your email address, password (stored as a
          bcrypt hash), profile details (display name, date of birth, gender, bio, city, interests,
          and uploaded photos), optional selfie verification images, approximate location coordinates
          (when you opt in), and messages exchanged with your matches.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">2. How We Use Your Information</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>To display your profile to compatible nearby members based on your preferences.</li>
          <li>To deliver real-time chat, match alerts, and account security emails (such as password resets).</li>
          <li>To verify identity badges, moderate reported content, and prevent fraud or spam.</li>
          <li>To process optional coin top-ups and Premium subscriptions via M-Pesa, Paystack, or Google Play Billing.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">3. Voice &amp; Video Calls (Zero Recording)</h2>
        <p>
          SparkLovo offers real-time voice and video calls powered by LiveKit.{" "}
          <strong>No voice or video calls are ever recorded, stored, or archived</strong> on
          SparkLovo servers or by our calling infrastructure. Camera and microphone permissions are
          requested only when you choose to start or answer a call, and you can toggle your camera,
          mute audio, adjust video quality, or end &amp; report a call at any time.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">4. Payments &amp; Third-Party Services</h2>
        <p>
          We never store full payment card numbers or M-Pesa PINs. Payments are processed directly
          by licensed payment providers (Safaricom M-Pesa Daraja, Paystack, and Google Play). We
          retain only transaction references, amounts, and fulfillment status for wallet accounting
          and customer support.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">4. Data Retention & Account Deletion</h2>
        <p>
          You can permanently delete your account at any time from <strong>Settings</strong> on web
          or inside the SparkLovo Android app. Deleting your account removes your profile, photos,
          matches, messages, and device tokens from active service. See our{" "}
          <a href="/delete-account" className="font-semibold text-pink-600 underline">
            Account Deletion Guide
          </a>{" "}
          for details.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">5. Contact</h2>
        <p>
          For privacy questions or data requests, contact our support team at{" "}
          <span className="font-medium text-slate-900">support@sparklovo.com</span>.
        </p>
      </section>
    </LegalPageShell>
  )
}
