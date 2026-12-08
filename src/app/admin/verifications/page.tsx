export const instant = false

import { connection } from "next/server"
import { prisma } from "@/lib/prisma"
import VerificationActions from "./verification-actions"

export default async function AdminVerifications() {
  await connection()
  const requests = await prisma.verificationRequest.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    include: {
      user: {
        include: {
          profile: {
            include: {
              photos: {
                where: { status: { not: "REJECTED" } },
                orderBy: [{ isPrimary: "desc" }, { order: "asc" }],
                take: 1,
              },
            },
          },
        },
      },
    },
    take: 50,
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Profile Verifications
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Compare each user&apos;s submitted selfie against their primary profile photo to award a verified badge.
        </p>
      </div>

      {requests.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-12 text-center shadow-xs">
          <p className="text-base font-semibold text-slate-900">
            No pending verification requests
          </p>
          <p className="mt-1 text-sm text-slate-500">
            New selfie verification submissions will appear here for review.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {requests.map((req) => {
            const profilePhoto = req.user.profile?.photos?.[0]?.url ?? null
            const name = req.user.profile?.displayName ?? req.user.email

            return (
              <div
                key={req.id}
                className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-base font-semibold text-slate-900">
                      {name}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {req.user.email} · Submitted{" "}
                      {new Date(req.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    PENDING
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="mb-1 text-xs font-medium text-slate-500">
                      Profile Photo
                    </div>
                    {profilePhoto ? (
                      <img
                        src={profilePhoto}
                        alt="Profile"
                        className="aspect-square w-full rounded-xl border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex aspect-square items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400">
                        No profile photo
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="mb-1 text-xs font-medium text-slate-500">
                      Verification Selfie
                    </div>
                    <img
                      src={req.selfieUrl}
                      alt="Submitted selfie"
                      className="aspect-square w-full rounded-xl border border-slate-200 object-cover"
                    />
                  </div>
                </div>

                <VerificationActions requestId={req.id} />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
