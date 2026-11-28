import { Activity, AlertTriangle, ScanLine, ShieldCheck } from "lucide-react";
import { ALL_CATEGORIES } from "../utils";

const TONES = {
  cyan: {
    line: "via-cyan-400/50",
    icon: "border-cyan-400/20 bg-cyan-400/10 text-cyan-300",
    bar: "from-cyan-400 to-teal-400",
  },
  rose: {
    line: "via-rose-400/50",
    icon: "border-rose-500/20 bg-rose-500/10 text-rose-300",
    bar: "from-rose-400 to-orange-400",
  },
  emerald: {
    line: "via-emerald-400/50",
    icon: "border-emerald-400/20 bg-emerald-400/10 text-emerald-300",
    bar: "from-emerald-400 to-teal-400",
  },
  amber: {
    line: "via-amber-400/50",
    icon: "border-amber-400/20 bg-amber-400/10 text-amber-300",
    bar: "from-amber-400 to-orange-400",
  },
};

export default function KpiBar({ stats, categories, filter, onFilterChange }) {
  const total = stats?.total ?? 0;
  const resolved = stats?.resolved ?? 0;
  const resolvedRate = stats?.resolved_percentage ?? 0;
  const high = stats?.high_severity ?? 0;
  const review = stats?.needs_review ?? 0;

  const tiles = [
    {
      label: "Signals logged",
      value: total.toLocaleString(),
      hint: "Reports in the civic grid",
      icon: Activity,
      tone: "cyan",
    },
    {
      label: "High severity",
      value: high.toLocaleString(),
      hint: "Immediate dispatch required",
      icon: AlertTriangle,
      tone: "rose",
    },
    {
      label: "Resolved rate",
      value: `${resolvedRate.toFixed(0)}%`,
      hint: `${resolved} of ${total} reports closed`,
      icon: ShieldCheck,
      tone: "emerald",
      progress: resolvedRate,
    },
    {
      label: "Needs review",
      value: review.toLocaleString(),
      hint: "Model confidence below 60%",
      icon: ScanLine,
      tone: "amber",
    },
  ];

  return (
    <section aria-label="Civic metrics" className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((tile, index) => {
          const tone = TONES[tile.tone];
          const Icon = tile.icon;
          return (
            <div
              key={tile.label}
              className="panel group relative overflow-hidden p-4 animate-fade-up"
              style={{ animationDelay: `${index * 45}ms` }}
            >
              <div
                className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent ${tone.line} to-transparent`}
              />
              <div className="flex items-start justify-between gap-2">
                <span className="label-mono leading-tight">{tile.label}</span>
                <span
                  className={`grid h-7 w-7 place-items-center rounded-lg border ${tone.icon}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-2.5 font-mono text-[26px] font-semibold leading-none tabular-nums text-white sm:text-3xl">
                {tile.value}
              </p>
              {typeof tile.progress === "number" ? (
                <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${tone.bar}`}
                    style={{ width: `${Math.max(0, Math.min(100, tile.progress))}%` }}
                  />
                </div>
              ) : null}
              <p className="mt-2 text-[11px] leading-tight text-slate-500">
                {tile.hint}
              </p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.05] bg-ink-900/40 px-3 py-2.5">
        <span className="label-mono mr-1 shrink-0">Route filter</span>
        <FilterPill
          active={filter === ALL_CATEGORIES}
          label="All issues"
          count={total}
          onClick={() => onFilterChange(ALL_CATEGORIES)}
        />
        {categories.map((category) => (
          <FilterPill
            key={category.name}
            active={filter === category.name}
            label={category.name}
            count={category.count}
            onClick={() => onFilterChange(category.name)}
          />
        ))}
      </div>
    </section>
  );
}

function FilterPill({ active, label, count, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
        active
          ? "border-cyan-300/60 bg-cyan-400 text-ink-950 shadow-[0_4px_16px_rgba(34,211,238,0.2)]"
          : "border-white/[0.07] bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-slate-200"
      }`}
    >
      {label}
      <span
        className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] tabular-nums ${
          active ? "bg-ink-950/15 text-ink-950" : "bg-white/[0.06] text-slate-500"
        }`}
      >
        {count ?? 0}
      </span>
    </button>
  );
}