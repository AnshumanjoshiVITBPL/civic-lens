import { ChevronRight, MapPin, Plus, RefreshCw } from "lucide-react";
import { StatusBadge } from "./Badges";
import { severityStyle, timeAgo } from "../utils";

export default function ReportFeed({
  reports,
  totalCount,
  loading,
  refreshing,
  onRefresh,
  onSelect,
  onOpenReport,
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3.5">
        <div>
          <p className="label-mono">Live incident feed</p>
          <p className="mt-1 text-sm font-semibold text-slate-100">
            {reports.length}
            <span className="font-normal text-slate-500"> of {totalCount} signals</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="Refresh reports"
          className="focus-ring grid h-8 w-8 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.02] text-slate-400 transition hover:border-cyan-400/30 hover:text-cyan-300 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {loading && reports.length === 0 ? (
          <FeedSkeleton />
        ) : reports.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="grid h-11 w-11 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.03]">
              <MapPin className="h-5 w-5 text-slate-500" />
            </div>
            <p className="mt-3 text-xs font-medium text-slate-300">
              {totalCount > 0 ? "No signals in this route" : "No reports logged yet"}
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
              {totalCount > 0
                ? "Try a different category filter to see the rest of the grid."
                : "Capture a photo to let the AI classifier assign category, severity and department."}
            </p>
            {totalCount === 0 ? (
              <button
                type="button"
                onClick={onOpenReport}
                className="focus-ring mt-3 inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-2 text-[11px] font-semibold text-ink-950 transition hover:bg-cyan-300"
              >
                <Plus className="h-3 w-3" /> File a report
              </button>
            ) : null}
          </div>
        ) : (
          reports.map((report) => {
            const tone = severityStyle(report.severity);
            return (
              <button
                key={report.id}
                type="button"
                onClick={() => onSelect(report)}
                className="focus-ring group flex w-full items-stretch gap-3 rounded-2xl border border-white/[0.05] bg-white/[0.02] p-2.5 text-left transition hover:border-cyan-400/25 hover:bg-cyan-400/[0.035]"
              >
                <div className="relative h-16 w-[76px] shrink-0 overflow-hidden rounded-xl border border-white/[0.06] bg-ink-950">
                  <img
                    src={report.original_image_b64}
                    alt=""
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <span className="absolute left-1 top-1 rounded bg-ink-950/85 px-1 py-0.5 font-mono text-[7px] uppercase tracking-[0.16em] text-cyan-300">
                    AI
                  </span>
                </div>

                <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-[13px] font-semibold leading-tight text-slate-100">
                      {report.category}
                    </p>
                    <span className="shrink-0 font-mono text-[9px] text-slate-600">
                      #{report.id}
                    </span>
                  </div>
                  <p className="truncate text-[10px] text-slate-500">
                    {report.department}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <StatusBadge status={report.status} />
                    <span className="inline-flex items-center gap-1 font-mono text-[9px] text-slate-500">
                      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                      {report.severity}
                    </span>
                    <span className="font-mono text-[9px] text-slate-600">
                      {timeAgo(report.created_at)}
                    </span>
                  </div>
                </div>

                <ChevronRight className="mt-6 h-3.5 w-3.5 shrink-0 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-cyan-300" />
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

function FeedSkeleton() {
  return (
    <div className="space-y-2">
      {[0, 1, 2, 3].map((index) => (
        <div
          key={index}
          className="flex animate-pulse gap-3 rounded-2xl border border-white/[0.04] bg-white/[0.02] p-2.5"
        >
          <div className="h-16 w-[76px] shrink-0 rounded-xl bg-white/[0.05]" />
          <div className="flex flex-1 flex-col justify-between py-1">
            <div className="h-3 w-2/3 rounded bg-white/[0.06]" />
            <div className="h-2 w-1/2 rounded bg-white/[0.04]" />
            <div className="h-2 w-1/3 rounded bg-white/[0.04]" />
          </div>
        </div>
      ))}
    </div>
  );
}