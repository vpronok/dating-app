/**
 * Transactional email helper powered by Resend REST API (zero extra dependencies).
 * Set RESEND_API_KEY and EMAIL_FROM (e.g. "SparkLovo <noreply@yourdomain.com>") in .env.
 * In local dev without RESEND_API_KEY, emails are logged to the server console.
 */

export interface SendEmailInput {
  to: string
  subject: string
  html: string
  text: string
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim())
}

export async function sendEmail(input: SendEmailInput): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = process.env.EMAIL_FROM?.trim()

  if (!apiKey || !from) {
    if (process.env.NODE_ENV !== "production") {
      console.log(
        `\n[DEV EMAIL] To: ${input.to}\nSubject: ${input.subject}\n${input.text}\n`
      )
      return { ok: true }
    }
    return { ok: false, error: "Email service is not configured (RESEND_API_KEY / EMAIL_FROM)" }
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    })

    if (!res.ok) {
      const body = await res.text().catch(() => "")
      console.error("Resend API error:", res.status, body)
      return { ok: false, error: `Email delivery failed (${res.status})` }
    }

    return { ok: true }
  } catch (err) {
    console.error("Resend request failed:", err)
    return { ok: false, error: "Email service unreachable" }
  }
}

export async function sendPasswordResetEmail(to: string, resetUrl: string) {
  const safeUrl = resetUrl.replace(/"/g, "&quot;")
  const subject = "Reset your SparkLovo password"
  const text = [
    "Hi,",
    "",
    "We received a request to reset your SparkLovo account password.",
    "Open the link below within 1 hour to choose a new password:",
    "",
    resetUrl,
    "",
    "If you didn't request this, you can safely ignore this email.",
    "",
    "— The SparkLovo Team",
  ].join("\n")

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #0f172a;">
      <div style="background: linear-gradient(135deg, #ec4899, #f43f5e); padding: 20px 24px; border-radius: 16px 16px 0 0; color: #ffffff;">
        <h1 style="margin: 0; font-size: 20px; font-weight: 700;">SparkLovo</h1>
      </div>
      <div style="border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 16px 16px; padding: 24px; background: #ffffff;">
        <h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">Reset your password</h2>
        <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
          We received a request to reset the password for your SparkLovo account. Click the button below within <strong>1 hour</strong> to set a new password.
        </p>
        <a href="${safeUrl}" style="display: inline-block; background: #ec4899; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 22px; border-radius: 10px;">
          Reset Password
        </a>
        <p style="margin: 20px 0 0; font-size: 12px; line-height: 1.5; color: #64748b;">
          If the button doesn't work, copy and paste this link into your browser:<br />
          <span style="word-break: break-all; color: #ec4899;">${safeUrl}</span>
        </p>
        <p style="margin: 16px 0 0; font-size: 12px; color: #94a3b8;">
          If you didn't ask to reset your password, you can safely ignore this email.
        </p>
      </div>
    </div>
  `.trim()

  return sendEmail({ to, subject, html, text })
}

export async function sendVerificationEmail(to: string, verifyUrl: string) {
  const safeUrl = verifyUrl.replace(/"/g, "&quot;")
  const subject = "Welcome to SparkLovo — Confirm your email"
  const text = [
    "Welcome to SparkLovo!",
    "",
    "Thanks for creating your account. Please confirm that you own this email address by opening the link below within 24 hours:",
    "",
    verifyUrl,
    "",
    "Once confirmed, you can complete your profile, discover matches nearby, and start chatting.",
    "",
    "If you didn't sign up for SparkLovo, you can safely ignore this email.",
    "",
    "— The SparkLovo Team",
  ].join("\n")

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #0f172a;">
      <div style="background: linear-gradient(135deg, #ec4899, #f43f5e); padding: 22px 24px; border-radius: 16px 16px 0 0; color: #ffffff;">
        <h1 style="margin: 0; font-size: 22px; font-weight: 700;">Welcome to SparkLovo</h1>
        <p style="margin: 6px 0 0; font-size: 13px; color: rgba(255,255,255,0.9);">Real connections · Nearby matches · Instant chat</p>
      </div>
      <div style="border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 16px 16px; padding: 24px; background: #ffffff;">
        <h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">Confirm your email address</h2>
        <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
          Thanks for joining <strong>SparkLovo</strong>! Please verify your email address within <strong>24 hours</strong> to activate your account and start meeting people near you.
        </p>
        <a href="${safeUrl}" style="display: inline-block; background: #ec4899; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 24px; border-radius: 10px;">
          Verify Email &amp; Get Started
        </a>
        <p style="margin: 20px 0 0; font-size: 12px; line-height: 1.5; color: #64748b;">
          If the button doesn't work, copy and paste this link into your browser:<br />
          <span style="word-break: break-all; color: #ec4899;">${safeUrl}</span>
        </p>
        <p style="margin: 16px 0 0; font-size: 12px; color: #94a3b8;">
          If you didn't create a SparkLovo account, you can safely ignore this email.
        </p>
      </div>
    </div>
  `.trim()

  return sendEmail({ to, subject, html, text })
}
