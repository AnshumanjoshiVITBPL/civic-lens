import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

const TONES = {
  success: {
    icon: CheckCircle2,
    iconClass: "text-emerald-300",
    border: "border-emerald-400/25",
    glow: "shadow-[0_12px_40px_rgba(16,185,129,0.12)]",
  },
  error: {
    icon: AlertTriangle,
    iconClass: "text-rose-300",
    border: "border-rose-400/25",
    glow: "shadow-[0_12px_40px_rgba(244,63,94,0.12)]",
  },
  info: {
    icon: Info,
    iconClass: "text-cyan-300",
    border: "border-cyan-400/25",
    glow: "shadow-[0_12px_40px_rgba(34,211,238,0.12)]",
  },
};

export default function Toasts({ toasts, onDismiss }) {
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[2000] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2">
      {toasts.map((toast) => {
        const tone = TONES[toast.type] || TONES.info;
        const Icon = tone.icon;
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-2xl border ${tone.border} bg-ink-950/95 p-3.5 ${tone.glow} animate-slide-in backdrop-blur-xl`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone.iconClass}`} />
            <p className="flex-1 text-[11px] leading-relaxed text-slate-200">
              {toast.message}
            </p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-slate-500 transition hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}