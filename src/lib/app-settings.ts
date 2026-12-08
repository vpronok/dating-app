import { prisma } from "@/lib/prisma"

export type PhotoApprovalMode = "AUTO_APPROVE" | "MANUAL_REVIEW"

export async function getAppSettings() {
  return prisma.appSetting.upsert({
    where: { id: "singleton" },
    update: {},
    create: {
      id: "singleton",
      photoApprovalMode: "AUTO_APPROVE",
    },
  })
}
