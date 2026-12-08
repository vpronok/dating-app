export const MIN_RECHARGE_USD = 1.5
export const MAX_RECHARGE_USD = 25.0

export type CoinQuote = {
  amountUsd: number
  unitPriceUsd: number
  coins: number
  tierName: string
  savingsPercent: number
}

/**
 * Tiered coin pricing:
 *  - $1.50 – $5.00   => $0.15 / coin
 *  - $5.01 – $15.00  => $0.10 / coin
 *  - $15.01 – $25.00 => $0.06 / coin
 */
export function calculateCoinPurchase(rawAmountUsd: number): CoinQuote | null {
  if (!Number.isFinite(rawAmountUsd)) return null
  const cents = Math.round(rawAmountUsd * 100)
  if (cents < 150 || cents > 2500) return null

  let unitCents: number
  let tierName: string
  let savingsPercent: number

  if (cents <= 500) {
    unitCents = 15
    tierName = "Standard ($0.15 / coin)"
    savingsPercent = 0
  } else if (cents <= 1500) {
    unitCents = 10
    tierName = "Popular ($0.10 / coin)"
    savingsPercent = 33
  } else {
    unitCents = 6
    tierName = "Best Value ($0.06 / coin)"
    savingsPercent = 60
  }

  const coins = Math.floor(cents / unitCents)
  return {
    amountUsd: cents / 100,
    unitPriceUsd: unitCents / 100,
    coins,
    tierName,
    savingsPercent,
  }
}

export function normalizeKenyanPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "")
  if (digits.length === 10 && (digits.startsWith("07") || digits.startsWith("01"))) {
    return `254${digits.slice(1)}`
  }
  if (digits.length === 12 && (digits.startsWith("2547") || digits.startsWith("2541"))) {
    return digits
  }
  if (digits.length === 9 && (digits.startsWith("7") || digits.startsWith("1"))) {
    return `254${digits}`
  }
  return null
}

export function isSandboxPaymentsEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.ALLOW_SANDBOX_PAYMENTS === "true"
  )
}
