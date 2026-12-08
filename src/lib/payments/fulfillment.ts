import { prisma } from "@/lib/prisma"

export async function completePaymentTransaction(
  paymentId: string,
  options?: {
    externalRef?: string
    status?: "COMPLETED" | "MANUALLY_CREDITED"
    grantedByAdminId?: string
    reason?: string
  }
) {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.paymentTransaction.findUnique({
      where: { id: paymentId },
    })
    if (!payment) {
      return { ok: false as const, error: "Payment not found" }
    }
    if (
      payment.status === "COMPLETED" ||
      payment.status === "MANUALLY_CREDITED"
    ) {
      return { ok: true as const, alreadyCompleted: true, payment }
    }

    const nextStatus = options?.status ?? "COMPLETED"
    const updatedPayment = await tx.paymentTransaction.update({
      where: { id: paymentId },
      data: {
        status: nextStatus,
        externalRef: options?.externalRef ?? payment.externalRef,
        completedAt: new Date(),
      },
    })

    if (payment.kind === "COIN_TOPUP" && payment.coinsGranted > 0) {
      const updatedUser = await tx.user.update({
        where: { id: payment.userId },
        data: { coinBalance: { increment: payment.coinsGranted } },
        select: { coinBalance: true },
      })

      await tx.coinTransaction.create({
        data: {
          userId: payment.userId,
          amount: payment.coinsGranted,
          balanceAfter: updatedUser.coinBalance,
          type:
            nextStatus === "MANUALLY_CREDITED" ? "ADMIN_CREDIT" : "PURCHASE",
          description:
            options?.reason ??
            `Purchased ${payment.coinsGranted} coins ($${payment.amountUsd.toFixed(2)}) via ${payment.provider}`,
          reference: options?.externalRef ?? payment.externalRef ?? payment.id,
          grantedByAdminId: options?.grantedByAdminId ?? null,
        },
      })
    } else if (payment.kind === "PREMIUM_MONTHLY") {
      const days = payment.premiumDays > 0 ? payment.premiumDays : 30
      const user = await tx.user.findUnique({
        where: { id: payment.userId },
        select: { premiumUntil: true, coinBalance: true },
      })
      const now = new Date()
      const base =
        user?.premiumUntil && user.premiumUntil > now ? user.premiumUntil : now
      const nextPremiumUntil = new Date(
        base.getTime() + days * 24 * 60 * 60 * 1000
      )

      await tx.user.update({
        where: { id: payment.userId },
        data: { premiumUntil: nextPremiumUntil },
      })

      await tx.coinTransaction.create({
        data: {
          userId: payment.userId,
          amount: 0,
          balanceAfter: user?.coinBalance ?? 0,
          type:
            nextStatus === "MANUALLY_CREDITED" ? "ADMIN_CREDIT" : "PURCHASE",
          description:
            options?.reason ??
            `Activated Monthly Premium (${days} days, $${payment.amountUsd.toFixed(2)}) via ${payment.provider}`,
          reference: options?.externalRef ?? payment.externalRef ?? payment.id,
          grantedByAdminId: options?.grantedByAdminId ?? null,
        },
      })
    }

    return { ok: true as const, alreadyCompleted: false, payment: updatedPayment }
  })
}
