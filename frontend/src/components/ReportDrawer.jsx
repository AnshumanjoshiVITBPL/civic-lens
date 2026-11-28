import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  Crosshair,
  Image as ImageIcon,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Send,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { api } from "../api";
import { SeverityBadge } from "./Badges";

const MAX_FILE_BYTES = 25 * 1024 * 1024;

export default function ReportDrawer({
  onClose,
  onCreated,
  location,
  onLocationChange,
  locationOrigin,
  pickMode,
  onTogglePick,
}) {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [analysisState, setAnalysisState] = useState("idle");
  const [analysisError, setAnalysisError] = useState("");
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [notes, setNotes] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [geoState, setGeoState] = useState("idle");
  const [geoMessage, setGeoMessage] = useState("Acquiring GPS lock…");

  const inputRef = useRef(null);
  const requestIdRef = useRef(0);

  const analysisSuccess =
    analysisState === "done" && analysis?.status === "SUCCESS";
  const analysisRejected =
    analysisState === "done" && analysis?.status === "REJECTED";
  const canSubmit = Boolean(
    file && analysisSuccess && location && !submitting
  );

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const requestGps = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setGeoState("unavailable");
      setGeoMessage("Geolocation is unavailable. Drop the pin on the map instead.");
      return;
    }
    setGeoState("locating");
    setGeoMessage("Acquiring GPS lock…");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        setGeoState("found");
        setGeoMessage(`GPS lock acquired (±${Math.round(accuracy)} m).`);
        onLocationChange({ lat: latitude, lng: longitude });
      },
      (error) => {
        setGeoState(error.code === 1 ? "denied" : "error");
        setGeoMessage(
          error.code === 1
            ? "Location permission denied. Pick the spot on the map instead."
            : "GPS unavailable. Pick the spot on the map instead."
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, [onLocationChange]);

  useEffect(() => {
    requestGps();
    // Intentionally runs once when the intake panel opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose, submitting]);

  async function runAnalysis(nextFile) {
    const requestId = ++requestIdRef.current;
    setAnalysisState("loading");
    setAnalysis(null);
    setAnalysisError("");
    setSubmitError("");
    try {
      const result = await api.analyzeImage(nextFile);
      if (requestId !== requestIdRef.current) return;
      setAnalysis(result);
      setAnalysisState("done");
      setShowHeatmap(result.status === "SUCCESS");
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      setAnalysisError(error.message);
      setAnalysisState("error");
    }
  }

  function handleFiles(list) {
    const nextFile = list?.[0];
    if (!nextFile) return;
    const looksLikeImage =
      nextFile.type.startsWith("image/") ||
      /\.(jpe?g|png|webp)$/i.test(nextFile.name);
    if (!looksLikeImage) {
      setFileError("Please choose a JPG, PNG, or WEBP photo.");
      return;
    }
    if (nextFile.size > MAX_FILE_BYTES) {
      setFileError("Photo is larger than 25 MB. Choose a smaller image.");
      return;
    }
    setFileError("");
    setFile(nextFile);
    runAnalysis(nextFile);
  }

  function clearPhoto() {
    requestIdRef.current += 1;
    setFile(null);
    setAnalysis(null);
    setAnalysisState("idle");
    setAnalysisError("");
    setShowHeatmap(false);
    setFileError("");
    if (inputRef.current) inputRef.current.value = "";
  }

  async function handleSubmit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const report = await api.createReport({
        file,
        latitude: location.lat,
        longitude: location.lng,
        notes: notes.trim(),
      });
      onCreated(report);
    } catch (error) {
      setSubmitError(error.message);
      if (error.status === 422 && error.payload?.detail?.status === "REJECTED") {
        setAnalysis({
          status: "REJECTED",
          message: error.payload.detail.message,
          quality: error.payload.detail.quality,
        });
        setAnalysisState("done");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const displayedMessage =
    locationOrigin === "map"
      ? "Custom pin placed manually on the map."
      : geoMessage;

  return (
    <div className="pointer-events-none fixed inset-0 z-[1000] flex justify-end">
      <aside
        role="dialog"
        aria-label="File a civic issue report"
        className="pointer-events-auto relative flex h-full w-full max-w-[480px] animate-slide-in flex-col border-l border-white/10 bg-ink-900 shadow-[-30px_0_80px_rgba(0,0,0,0.6)]"
      >
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent" />

        <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] px-5 pb-4 pt-5">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-2xl border border-cyan-400/20 bg-cyan-400/10">
              <Camera className="h-5 w-5 text-cyan-300" />
            </div>
            <div>
              <p className="label-mono text-cyan-300/70">Field intake</p>
              <h2 className="mt-0.5 text-base font-semibold text-white">
                Report a civic issue
              </h2>
              <p className="text-[10px] text-slate-500">
                One photo · AI routes it automatically
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close report form"
            className="focus-ring grid h-8 w-8 place-items-center rounded-lg border border-white/[0.07] text-slate-400 transition hover:border-white/20 hover:text-white disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          <section>
            <SectionHeader
              index="01"
              title="Capture photo"
              description="Drop a street-level photo. The quality gate rejects blurry or badly lit images."
            />

            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(event) => {
                handleFiles(event.target.files);
                event.target.value = "";
              }}
            />

            <div
              role="button"
              tabIndex={0}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  inputRef.current?.click();
                }
              }}
              onDragOver={(event) => {
                event.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragActive(false);
                handleFiles(event.dataTransfer.files);
              }}
              className={`relative mt-3 min-h-[170px] cursor-pointer overflow-hidden rounded-2xl border border-dashed transition ${
                dragActive
                  ? "border-cyan-400/70 bg-cyan-400/[0.07]"
                  : "border-white/10 bg-white/[0.02] hover:border-cyan-400/35 hover:bg-white/[0.03]"
              }`}
            >
              {previewUrl ? (
                <>
                  <img
                    src={previewUrl}
                    alt="Selected civic issue"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/10 to-ink-950/20" />
                  <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-white/10 bg-ink-950/80 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.16em] text-slate-300 backdrop-blur">
                    <Camera className="h-2.5 w-2.5" /> Field capture
                  </span>
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-white">
                        {file?.name}
                      </p>
                      <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate-500">
                        {(file.size / (1024 * 1024)).toFixed(2)} MB · tap to replace
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        clearPhoto();
                      }}
                      aria-label="Remove photo"
                      className="focus-ring grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 bg-ink-950/80 text-slate-300 backdrop-blur transition hover:border-rose-400/40 hover:text-rose-300"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {analysisState === "loading" ? (
                    <div className="pointer-events-none absolute inset-0 overflow-hidden">
                      <div className="scan-line absolute inset-x-0 h-20 bg-gradient-to-b from-transparent via-cyan-400/30 to-transparent" />
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="flex min-h-[170px] flex-col items-center justify-center px-6 py-7 text-center">
                  <div className="grid h-11 w-11 place-items-center rounded-2xl border border-cyan-400/20 bg-cyan-400/10">
                    <Upload className="h-5 w-5 text-cyan-300" />
                  </div>
                  <p className="mt-3 text-xs font-medium text-slate-200">
                    Drop a photo or click to browse
                  </p>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                    JPG · PNG · WEBP — max 25 MB. Hold steady and avoid glare.
                  </p>
                </div>
              )}
            </div>

            {fileError ? (
              <p className="mt-2 flex items-center gap-1.5 text-[10px] text-rose-300">
                <AlertTriangle className="h-3 w-3" /> {fileError}
              </p>
            ) : null}

            {analysisState === "loading" ? (
              <div className="mt-3 flex items-center gap-3 rounded-2xl border border-cyan-400/20 bg-cyan-400/[0.05] p-3">
                <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
                <div>
                  <p className="text-[11px] font-medium text-cyan-100">
                    Running civic vision engine
                  </p>
                  <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-cyan-400/60">
                    MobileNetV2 · Grad-CAM · quality gate
                  </p>
                </div>
              </div>
            ) : null}

            {analysisSuccess ? (
              <div className="mt-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="label-mono text-cyan-300/70">AI detection</p>
                    <p className="mt-1 truncate text-sm font-semibold text-white">
                      {analysis.category}
                    </p>
                  </div>
                  <SeverityBadge severity={analysis.severity} />
                </div>

                <div className="mt-2.5 flex items-center justify-between font-mono text-[9px] text-slate-500">
                  <span>Confidence</span>
                  <span className="text-cyan-300">
                    {analysis.confidence.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${
                      analysis.manual_review
                        ? "from-amber-400 to-rose-400"
                        : "from-cyan-400 to-emerald-400"
                    }`}
                    style={{
                      width: `${Math.max(4, Math.min(100, analysis.confidence))}%`,
                    }}
                  />
                </div>

                <div className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-400">
                  <Building2 className="h-3 w-3 text-slate-500" />
                  Routed to
                  <span className="truncate font-medium text-slate-200">
                    {analysis.department}
                  </span>
                </div>

                {analysis.manual_review ? (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] p-2.5">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-300" />
                    <p className="text-[9px] leading-relaxed text-amber-100/75">
                      <span className="font-semibold text-amber-200">
                        Needs Manual Review
                      </span>{" "}
                      — confidence is under 60%. A human should verify this capture.
                    </p>
                  </div>
                ) : null}

                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex rounded-lg border border-white/10 bg-ink-950/70 p-0.5">
                    <button
                      type="button"
                      onClick={() => setShowHeatmap(false)}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[8px] uppercase tracking-[0.1em] transition ${
                        !showHeatmap
                          ? "bg-cyan-400 text-ink-950"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      <ImageIcon className="h-2.5 w-2.5" />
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
                      <Layers className="h-2.5 w-2.5" />
                      Grad-CAM
                    </button>
                  </div>
                  <div className="flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">
                    {analysis.manual_review ? "Review flag" : "AI verified"}
                    <CheckCircle2
                      className={`h-3 w-3 ${
                        analysis.manual_review
                          ? "text-amber-400/70"
                          : "text-emerald-400/70"
                      }`}
                    />
                  </div>
                </div>

                <div className="relative mt-2 overflow-hidden rounded-xl border border-white/[0.07]">
                  <img
                    src={
                      showHeatmap
                        ? analysis.gradcam_image_b64
                        : analysis.original_image_b64
                    }
                    alt={
                      showHeatmap
                        ? "Grad-CAM attention heatmap"
                        : "Original civic issue capture"
                    }
                    className="aspect-[4/3] w-full object-cover"
                  />
                  {showHeatmap ? (
                    <span className="absolute left-2 top-2 rounded-md border border-amber-400/25 bg-ink-950/85 px-1.5 py-1 font-mono text-[7px] uppercase tracking-[0.14em] text-amber-200 backdrop-blur">
                      AI attention
                    </span>
                  ) : null}
                </div>

                <div className="mt-2 flex items-center justify-between rounded-lg bg-white/[0.03] px-2 py-1.5 font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">
                  <span>Sharpness {analysis.quality?.blur_variance ?? "—"}</span>
                  <span>Brightness {analysis.quality?.brightness ?? "—"}</span>
                </div>
              </div>
            ) : null}

            {analysisRejected ? (
              <div className="mt-3 rounded-2xl border border-rose-500/25 bg-rose-500/[0.06] p-3.5">
                <div className="flex gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                  <div>
                    <p className="text-xs font-semibold text-rose-200">
                      Retake required
                    </p>
                    <p className="mt-1 text-[10px] leading-relaxed text-rose-100/70">
                      {analysis.message}
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <QualityMetric
                    label="Sharpness"
                    value={analysis.quality?.blur_variance ?? "—"}
                  />
                  <QualityMetric
                    label="Brightness"
                    value={analysis.quality?.brightness ?? "—"}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="focus-ring mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-400/10 px-2.5 py-1.5 text-[10px] font-medium text-rose-200 transition hover:bg-rose-400/15"
                >
                  <Camera className="h-3 w-3" /> Retake photo
                </button>
              </div>
            ) : null}

            {analysisState === "error" ? (
              <div className="mt-3 rounded-2xl border border-rose-500/25 bg-rose-500/[0.06] p-3.5">
                <div className="flex gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                  <div>
                    <p className="text-xs font-semibold text-rose-200">
                      Analysis failed
                    </p>
                    <p className="mt-1 text-[10px] leading-relaxed text-rose-100/70">
                      {analysisError}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => file && runAnalysis(file)}
                  className="focus-ring mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-400/10 px-2.5 py-1.5 text-[10px] font-medium text-rose-200 transition hover:bg-rose-400/15"
                >
                  <Sparkles className="h-3 w-3" /> Retry analysis
                </button>
              </div>
            ) : null}
          </section>

          <section>
            <SectionHeader
              index="02"
              title="Pin the location"
              description="Use device GPS or click the live map to place the report pin manually."
            />

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
                <p className="label-mono">Latitude</p>
                <p className="mt-1 font-mono text-[12px] text-slate-200">
                  {location ? location.lat.toFixed(6) : "—"}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
                <p className="label-mono">Longitude</p>
                <p className="mt-1 font-mono text-[12px] text-slate-200">
                  {location ? location.lng.toFixed(6) : "—"}
                </p>
              </div>
            </div>

            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={requestGps}
                disabled={geoState === "locating"}
                className="focus-ring inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-[10px] font-medium text-slate-300 transition hover:border-cyan-400/30 hover:text-cyan-200 disabled:opacity-60"
              >
                {geoState === "locating" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <LocateFixed className="h-3 w-3" />
                )}
                {geoState === "locating" ? "Locating…" : "Use GPS"}
              </button>
              <button
                type="button"
                onClick={onTogglePick}
                className={`focus-ring inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-[10px] font-medium transition ${
                  pickMode
                    ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-200 shadow-[0_0_20px_rgba(34,211,238,0.12)]"
                    : "border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-cyan-400/30 hover:text-cyan-200"
                }`}
              >
                <Crosshair className={`h-3 w-3 ${pickMode ? "animate-pulse" : ""}`} />
                {pickMode ? "Cancel map pick" : "Pick on map"}
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-[9px] leading-relaxed text-slate-500">
                {displayedMessage}
              </p>
              {locationOrigin === "gps" ? (
                <span className="shrink-0 rounded border border-emerald-400/25 bg-emerald-400/10 px-1.5 py-0.5 font-mono text-[7px] uppercase tracking-[0.14em] text-emerald-300">
                  GPS
                </span>
              ) : locationOrigin === "map" ? (
                <span className="shrink-0 rounded border border-cyan-400/25 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[7px] uppercase tracking-[0.14em] text-cyan-300">
                  Manual pin
                </span>
              ) : (
                <MapPin className="h-3 w-3 shrink-0 text-slate-600" />
              )}
            </div>
          </section>

          <section>
            <SectionHeader
              index="03"
              title="Citizen notes"
              description="Optional context for the field crew — landmarks, access notes, repeat complaints."
            />
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value.slice(0, 2000))}
              rows={3}
              placeholder="e.g. Opposite the bus depot, water collects here after rain…"
              className="focus-ring mt-3 w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2.5 text-[11px] leading-relaxed text-slate-200 placeholder:text-slate-600 focus:border-cyan-400/40"
            />
            <div className="mt-1 flex justify-end font-mono text-[8px] text-slate-600">
              {notes.length}/2000
            </div>
          </section>
        </div>

        <div className="border-t border-white/[0.06] bg-ink-900/95 px-5 py-4">
          {submitError ? (
            <p className="mb-2 flex items-start gap-1.5 rounded-lg border border-rose-500/20 bg-rose-500/[0.06] px-2.5 py-2 text-[10px] leading-relaxed text-rose-200">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              {submitError}
            </p>
          ) : null}
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="focus-ring inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-3 text-sm font-semibold text-ink-950 shadow-[0_10px_30px_rgba(34,211,238,0.2)] transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-slate-500 disabled:shadow-none"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {submitting ? "Filing report…" : "File civic report"}
          </button>
          <p className="mt-2 text-center text-[9px] leading-relaxed text-slate-600">
            {!file
              ? "Add a photo to begin the AI assessment."
              : analysisState === "loading"
                ? "Waiting for the vision engine to finish…"
                : !analysisSuccess
                  ? "A successful analysis is required before filing."
                  : !location
                    ? "Set a location with GPS or the map pin."
                    : `Ready · ${analysis.category} → ${analysis.department}`}
          </p>
        </div>
      </aside>
    </div>
  );
}

function SectionHeader({ index, title, description }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 font-mono text-[9px] font-medium tracking-[0.1em] text-cyan-400/70">
        {index}
      </span>
      <div>
        <h3 className="text-xs font-semibold text-slate-100">{title}</h3>
        <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
          {description}
        </p>
      </div>
    </div>
  );
}

function QualityMetric({ label, value }) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-ink-950/50 px-2 py-1.5">
      <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-slate-600">
        {label}
      </p>
      <p className="font-mono text-[11px] text-slate-300">{value}</p>
    </div>
  );
}