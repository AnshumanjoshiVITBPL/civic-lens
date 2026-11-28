export const DEFAULT_CENTER = [23.2599, 77.4126];
export const ALL_CATEGORIES = "All issues";
export const STATUS_FLOW = ["Reported", "In Progress", "Resolved"];

export function timeAgo(iso) {
  if (!iso) return "just now";
  const timestamp = new Date(iso).getTime();
  if (Number.isNaN(timestamp)) return "unknown";
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatCoords(lat, lng) {
  if (lat == null || lng == null) return "Not set";
  return `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
}

export function pinClass(report) {
  if (report.status === "Resolved") return "cl-pin-resolved";
  if (report.severity === "High") return "cl-pin-high";
  if (report.severity === "Medium") return "cl-pin-medium";
  return "cl-pin-low";
}

export const severityStyles = {
  High: {
    badge: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
    text: "text-rose-300",
  },
  Medium: {
    badge: "border-amber-400/30 bg-amber-400/10 text-amber-300",
    dot: "bg-amber-400",
    text: "text-amber-300",
  },
  Low: {
    badge: "border-sky-400/30 bg-sky-400/10 text-sky-300",
    dot: "bg-sky-400",
    text: "text-sky-300",
  },
};

export const statusStyles = {
  Reported: {
    badge: "border-sky-400/25 bg-sky-400/10 text-sky-300",
    dot: "bg-sky-400",
    button: "border-sky-400/40 bg-sky-400/15 text-sky-200",
  },
  "In Progress": {
    badge: "border-amber-400/25 bg-amber-400/10 text-amber-300",
    dot: "bg-amber-400",
    button: "border-amber-400/40 bg-amber-400/15 text-amber-200",
  },
  Resolved: {
    badge: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
    dot: "bg-emerald-400",
    button: "border-emerald-400/40 bg-emerald-400/15 text-emerald-200",
  },
};

export function severityStyle(severity) {
  return severityStyles[severity] || severityStyles.Low;
}

export function statusStyle(status) {
  return statusStyles[status] || statusStyles.Reported;
}