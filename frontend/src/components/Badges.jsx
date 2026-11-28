import { statusStyle, severityStyle } from "../utils";

export function StatusBadge({ status, className = "" }) {
  const tone = statusStyle(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.12em] ${tone.badge} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      {status}
    </span>
  );
}

export function SeverityBadge({ severity, className = "" }) {
  const tone = severityStyle(severity);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] ${tone.badge} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      {severity} severity
    </span>
  );
}