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

export async function sendEmailChangeVerificationEmail(
  to: string,
  verifyUrl: string
) {
  const safeUrl = verifyUrl.replace(/"/g, "&quot;")
  const subject = "Confirm your new SparkLovo email address"
  const text = [
    "Hi,",
    "",
    "You requested to change your SparkLovo account email to this address.",
    "Open the link below within 24 hours to confirm your new email address:",
    "",
    verifyUrl,
    "",
    "Until you verify, your previous email remains active on your account.",
    "If you did not request this change, you can safely ignore this email.",
    "",
    "— The SparkLovo Team",
  ].join("\n")

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #0f172a;">
      <div style="background: linear-gradient(135deg, #ec4899, #f43f5e); padding: 20px 24px; border-radius: 16px 16px 0 0; color: #ffffff;">
        <h1 style="margin: 0; font-size: 20px; font-weight: 700;">SparkLovo</h1>
      </div>
      <div style="border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 16px 16px; padding: 24px; background: #ffffff;">
        <h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">Confirm your new email address</h2>
        <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
          You requested to update your SparkLovo account email to <strong>${escapeHtml(to)}</strong>. Click the button below within <strong>24 hours</strong> to complete the change.
        </p>
        <a href="${safeUrl}" style="display: inline-block; background: #ec4899; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 22px; border-radius: 10px;">
          Verify New Email
        </a>
        <p style="margin: 20px 0 0; font-size: 12px; line-height: 1.5; color: #64748b;">
          If the button doesn't work, copy and paste this link into your browser:<br />
          <span style="word-break: break-all; color: #ec4899;">${safeUrl}</span>
        </p>
        <p style="margin: 16px 0 0; font-size: 12px; color: #94a3b8;">
          Your current email stays active until you verify this new address.
        </p>
      </div>
    </div>
  `.trim()

  return sendEmail({ to, subject, html, text })
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

const TX_TYPE_LABELS: Record<string, string> = {
  PURCHASE: "Credit Recharge",
  ADMIN_CREDIT: "Admin Credit",
  ADMIN_DEBIT: "Admin Adjustment",
  MESSAGE_SPEND: "Message Sent",
  SUPERLIKE_SPEND: "Super Like",
  BOOST_SPEND: "Profile Boost",
  CALL_SPEND: "Voice / Video Call",
}

export async function sendCreditStatementEmail(params: {
  to: string
  displayName: string | null
  coinBalance: number
  isPremium: boolean
  premiumUntil: string | null
  adminNote?: string
  payments: Array<{
    createdAt: string
    kind: string
    provider: string
    status: string
    amountUsd: number
    amountKes: number | null
    coinsGranted: number
    premiumDays: number
    externalRef: string | null
  }>
  transactions: Array<{
    createdAt: string
    type: string
    description: string
    amount: number
    balanceAfter: number
  }>
}) {
  const name = params.displayName || params.to
  const generatedAt = new Date().toUTCString()
  const subject = "Your SparkLovo Credit & Recharge Statement"

  const paymentRowsHtml =
    params.payments.length === 0
      ? `<tr><td colspan="5" style="padding:10px;color:#64748b;text-align:center;">No recharges recorded.</td></tr>`
      : params.payments
          .map((p) => {
            const label =
              p.kind === "PREMIUM_MONTHLY"
                ? `Monthly Premium (${p.premiumDays}d)`
                : `${p.coinsGranted} Coins`
            const amt =
              p.amountKes != null
                ? `$${p.amountUsd.toFixed(2)} (KSh ${p.amountKes.toLocaleString()})`
                : `$${p.amountUsd.toFixed(2)}`
            return `
              <tr style="border-top:1px solid #e2e8f0;">
                <td style="padding:8px 10px;font-size:12px;color:#334155;">${escapeHtml(new Date(p.createdAt).toLocaleString())}</td>
                <td style="padding:8px 10px;font-size:12px;color:#0f172a;font-weight:600;">${escapeHtml(label)}</td>
                <td style="padding:8px 10px;font-size:12px;color:#475569;">${escapeHtml(p.provider)}</td>
                <td style="padding:8px 10px;font-size:12px;color:#0f172a;">${escapeHtml(amt)}</td>
                <td style="padding:8px 10px;font-size:12px;font-weight:600;color:${p.status === "COMPLETED" ? "#059669" : p.status === "FAILED" ? "#dc2626" : "#d97706"};">${escapeHtml(p.status)}</td>
              </tr>`
          })
          .join("")

  const txRowsHtml =
    params.transactions.length === 0
      ? `<tr><td colspan="4" style="padding:10px;color:#64748b;text-align:center;">No credit activity recorded.</td></tr>`
      : params.transactions
          .map((t) => {
            const typeLabel = TX_TYPE_LABELS[t.type] ?? t.type
            const amtText = t.amount >= 0 ? `+${t.amount}` : `${t.amount}`
            return `
              <tr style="border-top:1px solid #e2e8f0;">
                <td style="padding:8px 10px;font-size:12px;color:#334155;">${escapeHtml(new Date(t.createdAt).toLocaleString())}</td>
                <td style="padding:8px 10px;font-size:12px;color:#0f172a;"><strong>${escapeHtml(typeLabel)}</strong><br/><span style="color:#64748b;">${escapeHtml(t.description)}</span></td>
                <td style="padding:8px 10px;font-size:12px;font-weight:700;text-align:right;color:${t.amount >= 0 ? "#059669" : "#dc2626"};">${escapeHtml(amtText)}</td>
                <td style="padding:8px 10px;font-size:12px;text-align:right;color:#334155;">${t.balanceAfter}</td>
              </tr>`
          })
          .join("")

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 680px; margin: 0 auto; padding: 24px; color: #0f172a;">
      <div style="background: linear-gradient(135deg, #ec4899, #f43f5e); padding: 20px 24px; border-radius: 16px 16px 0 0; color: #ffffff;">
        <h1 style="margin: 0; font-size: 20px; font-weight: 700;">SparkLovo · Credit &amp; Recharge Statement</h1>
        <p style="margin: 4px 0 0; font-size: 12px; color: rgba(255,255,255,0.9);">Generated ${escapeHtml(generatedAt)}</p>
      </div>
      <div style="border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 16px 16px; padding: 24px; background: #ffffff;">
        <p style="margin: 0 0 14px; font-size: 14px; color: #334155;">Hi <strong>${escapeHtml(name)}</strong>,</p>
        <p style="margin: 0 0 16px; font-size: 13px; line-height: 1.6; color: #475569;">
          As requested, here is your complete SparkLovo recharge and credit usage statement.
        </p>
        ${
          params.adminNote
            ? `<div style="margin: 0 0 16px; padding: 12px 14px; border-radius: 10px; background: #fdf2f8; border: 1px solid #fbcfe8; font-size: 13px; color: #831843;"><strong>Support Note:</strong> ${escapeHtml(params.adminNote)}</div>`
            : ""
        }
        <div style="margin: 0 0 20px; padding: 14px; border-radius: 12px; background: #f8fafc; border: 1px solid #e2e8f0; font-size: 13px;">
          <div><strong>Current Credit Balance:</strong> ${params.coinBalance} coins</div>
          <div style="margin-top:4px;"><strong>Subscription:</strong> ${
            params.isPremium
              ? `Monthly Premium active until ${escapeHtml(params.premiumUntil ? new Date(params.premiumUntil).toLocaleDateString() : "N/A")}`
              : "Standard Plan"
          }</div>
        </div>

        <h2 style="margin: 0 0 10px; font-size: 15px; color: #0f172a;">Recharges &amp; Payments</h2>
        <table style="width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; margin-bottom: 22px;">
          <thead>
            <tr style="background: #f8fafc; text-align: left;">
              <th style="padding:8px 10px;font-size:11px;color:#64748b;">Date</th>
              <th style="padding:8px 10px;font-size:11px;color:#64748b;">Item</th>
              <th style="padding:8px 10px;font-size:11px;color:#64748b;">Gateway</th>
              <th style="padding:8px 10px;font-size:11px;color:#64748b;">Amount</th>
              <th style="padding:8px 10px;font-size:11px;color:#64748b;">Status</th>
            </tr>
          </thead>
          <tbody>${paymentRowsHtml}</tbody>
        </table>

        <h2 style="margin: 0 0 10px; font-size: 15px; color: #0f172a;">Credit Deductions &amp; Activity</h2>
        <table style="width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0;">
          <thead>
            <tr style="background: #f8fafc; text-align: left;">
              <th style="padding:8px 10px;font-size:11px;color:#64748b;">Date</th>
              <th style="padding:8px 10px;font-size:11px;color:#64748b;">Activity</th>
              <th style="padding:8px 10px;font-size:11px;color:#64748b;text-align:right;">Coins</th>
              <th style="padding:8px 10px;font-size:11px;color:#64748b;text-align:right;">Balance</th>
            </tr>
          </thead>
          <tbody>${txRowsHtml}</tbody>
        </table>

        <p style="margin: 20px 0 0; font-size: 12px; color: #64748b;">
          If you have any questions about an entry on this statement, reply to SparkLovo Support.
        </p>
      </div>
    </div>
  `.trim()

  const text = [
    `SparkLovo Credit & Recharge Statement (${generatedAt})`,
    `Account: ${name} (${params.to})`,
    `Current Balance: ${params.coinBalance} coins`,
    `Subscription: ${params.isPremium ? `Monthly Premium until ${params.premiumUntil}` : "Standard Plan"}`,
    params.adminNote ? `Support Note: ${params.adminNote}` : "",
    "",
    "--- RECHARGES & PAYMENTS ---",
    ...(params.payments.length === 0
      ? ["None"]
      : params.payments.map(
          (p) =>
            `${new Date(p.createdAt).toISOString()} | ${p.kind} | ${p.provider} | $${p.amountUsd.toFixed(2)} | ${p.status}`
        )),
    "",
    "--- CREDIT DEDUCTIONS & ACTIVITY ---",
    ...(params.transactions.length === 0
      ? ["None"]
      : params.transactions.map(
          (t) =>
            `${new Date(t.createdAt).toISOString()} | ${TX_TYPE_LABELS[t.type] ?? t.type} (${t.description}) | ${t.amount >= 0 ? "+" : ""}${t.amount} | Bal: ${t.balanceAfter}`
        )),
  ]
    .filter((line) => line !== undefined)
    .join("\n")

  return sendEmail({ to: params.to, subject, html, text })
}
