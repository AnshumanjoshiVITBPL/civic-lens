import { useEffect, useState } from "react";
import { Plus, Radio, ScanLine } from "lucide-react";

export default function Header({ online, onOpenReport }) {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-ink-950/75 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-cyan-300 via-cyan-400 to-teal-600 shadow-[0_0_30px_rgba(34,211,238,0.25)]">
            <ScanLine className="h-5 w-5 text-ink-950" strokeWidth={2.3} />
            <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-ink-950 bg-emerald-400" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-[17px] font-semibold tracking-[0.24em] text-white sm:text-xl">
              CIVIC LENS
            </h1>
            <p className="hidden truncate font-mono text-[9px] uppercase tracking-[0.26em] text-slate-500 sm:block">
              AI civic intelligence · command center
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.02] px-3 py-1.5 md:flex">
            <Radio
              className={`h-3.5 w-3.5 ${online ? "text-emerald-400" : "text-rose-400"}`}
            />
            <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-slate-400">
              {online ? "Grid online" : "Grid offline"}
            </span>
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                online ? "animate-pulse bg-emerald-400" : "bg-rose-400"
              }`}
            />
          </div>

          <span className="hidden font-mono text-[10px] tabular-nums text-slate-500 lg:block">
            {now.toISOString().slice(11, 19)} UTC
          </span>

          <button
            type="button"
            onClick={onOpenReport}
            className="focus-ring inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-3.5 py-2.5 text-sm font-semibold text-ink-950 shadow-[0_8px_24px_rgba(34,211,238,0.22)] transition hover:bg-cyan-300 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.6} />
            <span className="hidden sm:inline">New report</span>
            <span className="sm:hidden">Report</span>
          </button>
        </div>
      </div>
    </header>
  );
}