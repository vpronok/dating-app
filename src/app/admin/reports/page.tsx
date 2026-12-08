export const instant = false

import { connection } from "next/server"
import { prisma } from "@/lib/prisma"
import ReportActions from "./report-actions"

export default async function AdminReports() {
  await connection()
  const reports = await prisma.report.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    include: {
      reporter: { include: { profile: true } },
      reported: { include: { profile: true } },
    },
    take: 100,
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          User Reports
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Review safety reports and take action on violating accounts.
        </p>
      </div>

      {reports.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-12 text-center shadow-xs">
          <p className="text-base font-semibold text-slate-900">No reports</p>
          <p className="mt-1 text-sm text-slate-500">
            All quiet — no safety reports have been submitted.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {reports.map((r) => (
            <li
              key={r.id}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <div className="min-w-0 space-y-1.5 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        r.status === "PENDING"
                          ? "bg-amber-100 text-amber-800"
                          : r.status === "ACTIONED"
                            ? "bg-red-100 text-red-700"
                            : r.status === "REVIEWED"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {r.status}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                      {r.reason}
                    </span>
                    <span className="text-xs text-slate-400">
                      {new Date(r.createdAt).toLocaleString()}
                    </span>
                  </div>

                  <div className="text-slate-700">
                    <span className="font-semibold text-slate-900">
                      {r.reported.profile?.displayName ?? r.reported.email}
                    </span>{" "}
                    <span className="text-slate-400">({r.reported.email})</span>{" "}
                    reported by{" "}
                    <span className="font-medium text-slate-900">
                      {r.reporter.profile?.displayName ?? r.reporter.email}
                    </span>
                  </div>

                  {r.details && (
                    <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">
                      &ldquo;{r.details}&rdquo;
                    </p>
                  )}
                </div>

                <ReportActions reportId={r.id} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
