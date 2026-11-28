import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  Clock,
  Gauge,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  Radio,
  Share2,
} from "lucide-react";
import { SeverityBadge, StatusBadge } from "./Badges";
import {
  STATUS_FLOW,
  formatCoords,
  formatDateTime,
  statusStyle,
} from "../utils";

const STATUS_ICONS = {
  Reported: Radio,
  "In Progress": Gauge,
  Resolved: Check,
};

function shareUrl(report) {
  const coords = `${Number(report.latitude).toFixed(5)}, ${Number(report.longitude).toFixed(5)}`;
  const link = `${window.location.origin}${window.location.pathname}?report=${report.id}`;
  const text = `Report #${report.id}: ${report.category} (${report.severity} severity) at ${coords}, routed to ${report.department}. Filed via CIVIC LENS.`;
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`;
}

export default function ReportDetail({
  report,
  onClose,
  onStatusChange,
  updating,
}) {
  const [showHeatmap, setShowHeatmap] = useState(false);

  useEffect(() => {
    setShowHeatmap(false);
  }, [report.id]);

  const osmUrl = `https://www.openstreetmap.org/?mlat=${report.latitude}&mlon=${report.longitude}#map=18/${report.latitude}/${report.longitude}`;

  return (
    <div className="flex h-full flex-col animate-fade-up">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
        <button
          type="button"
          onClick={onClose}
          className="focus-ring inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[11px] font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Incident feed
        </button>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-slate-600">
            Report #{report.id}
          </span>
          {updating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
          ) : null}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="relative aspect-[16/10] max-h-[236px] w-full overflow-hidden bg-ink-950">
          <img
            src={showHeatmap ? report.gradcam_image_b64 : report.original_image_b64}
            alt={`${report.category} report visual`}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
            <span className="rounded-full border border-white/10 bg-ink-950/80 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.18em] text-slate-300 backdrop-blur">
              {showHeatmap ? "Grad-CAM heatmap" : "Original capture"}
            </span>
            <div className="flex rounded-lg border border-white/10 bg-ink-950/85 p-0.5 backdrop-blur">
              <button
                type="button"
                onClick={() => setShowHeatmap(false)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[8px] uppercase tracking-[0.1em] transition ${
                  !showHeatmap
                    ? "bg-cyan-400 text-ink-950"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <ImageIcon className="h-3 w-3" />
                Original
              </button>
              <button
                type="button"
                onClick={() => setShowHeatmap(true)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[8px] uppercase tracking-[0.1em] transition ${
                  showHeatmap
                    ? "bg-amber-400 text-ink-950"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Layers className="h-3 w-3" />
                Grad-CAM
              </button>
            </div>
          </div>
          {showHeatmap ? (
            <div className="absolute inset-x-3 bottom-3 flex items-center gap-1.5 rounded-lg border border-amber-400/20 bg-ink-950/80 px-2 py-1.5 backdrop-blur">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
              <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-amber-200/80">
                Red regions drove the classification
              </span>
            </div>
          ) : null}
        </div>

        <div className="space-y-4 p-4">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="label-mono">AI classification</p>
                <h2 className="mt-1 truncate text-lg font-semibold text-white">
                  {report.category}
                </h2>
                <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-500">
                  {report.confidence.toFixed(1)}% confidence · {report.review_label}
                </p>
              </div>
              <SeverityBadge severity={report.severity} />
            </div>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${
                  report.needs_review
                    ? "from-amber-400 to-rose-400"
                    : "from-cyan-400 to-emerald-400"
                }`}
                style={{
                  width: `${Math.max(4, Math.min(100, report.confidence))}%`,
                }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-cyan-300/80" />
            <span className="text-[10px] text-slate-500">Routed to</span>
            <span className="truncate text-[11px] font-medium text-slate-200">
              {report.department}
            </span>
          </div>

          {report.needs_review ? (
            <div className="flex gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] p-3">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
              <p className="text-[10px] leading-relaxed text-amber-100/80">
                <span className="font-semibold text-amber-200">
                  Needs manual review.
                </span>{" "}
                Model confidence is below 60%. Verify the photo before dispatching a
                crew.
              </p>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/[0.05] bg-white/[0.02] p-2.5">
              <p className="label-mono">Status</p>
              <div className="mt-1.5">
                <StatusBadge status={report.status} />
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.05] bg-white/[0.02] p-2.5">
              <p className="label-mono">Filed</p>
              <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-300">
                <Clock className="h-3 w-3 text-slate-500" />
                {formatDateTime(report.created_at)}
              </div>
            </div>
            <div className="col-span-2 rounded-xl border border-white/[0.05] bg-white/[0.02] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="label-mono">Geolocation</p>
                <a
                  href={osmUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[9px] uppercase tracking-[0.1em] text-cyan-300/80 hover:text-cyan-200"
                >
                  Open OSM
                </a>
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 font-mono text-[11px] text-slate-300">
                <MapPin className="h-3 w-3 text-slate-500" />
                {formatCoords(report.latitude, report.longitude)}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="label-mono">Formal complaint</p>
              <a
                href={shareUrl(report)}
                target="_blank"
                rel="noreferrer"
                className="focus-ring inline-flex shrink-0 items-center gap-1 rounded-md border border-white/10 px-1.5 py-1 font-mono text-[8px] uppercase tracking-[0.1em] text-slate-400 transition hover:border-cyan-400/40 hover:text-cyan-200"
              >
                <Share2 className="h-2.5 w-2.5" />
                Share on X
              </a>
            </div>
            <p className="mt-1.5 whitespace-pre-line text-[11px] leading-relaxed text-slate-400">
              {report.description}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="label-mono">Accountability status</p>
              <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-slate-600">
                One-click update
              </span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {STATUS_FLOW.map((status) => {
                const Icon = STATUS_ICONS[status];
                const isCurrent = report.status === status;
                const tone = statusStyle(status);
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => onStatusChange(report, status)}
                    disabled={updating || isCurrent}
                    className={`focus-ring flex flex-col items-center gap-1.5 rounded-xl border px-1.5 py-2.5 font-mono text-[8px] uppercase tracking-[0.08em] transition ${
                      isCurrent
                        ? tone.button
                        : "border-white/[0.06] bg-white/[0.02] text-slate-500 hover:border-white/20 hover:text-slate-300"
                    } ${updating ? "opacity-60" : ""}`}
                  >
                    {updating && isCurrent ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Icon className="h-3.5 w-3.5" />
                    )}
                    {status}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[9px] leading-relaxed text-slate-600">
              Click any stage to immediately update the public record.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}