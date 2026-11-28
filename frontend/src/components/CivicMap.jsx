import { useEffect, useRef } from "react";
import L from "leaflet";
import { Crosshair, MapPin, Plus, X } from "lucide-react";
import { ALL_CATEGORIES, DEFAULT_CENTER, pinClass } from "../utils";

function buildIcon(report, selected) {
  return L.divIcon({
    className: "civic-marker",
    html: `<div class="cl-pin ${pinClass(report)}${
      selected ? " is-selected" : ""
    }"><span class="cl-pin-core"></span></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

const draftIcon = L.divIcon({
  className: "civic-marker",
  html: '<div class="cl-pin cl-pin-draft"><span class="cl-pin-core"></span></div>',
  iconSize: [34, 34],
  iconAnchor: [17, 17],
});

export default function CivicMap({
  reports,
  totalCount,
  filter,
  loading,
  selectedId,
  onSelect,
  draftLocation,
  pickMode,
  onPick,
  onCancelPick,
  flyTo,
  onOpenReport,
  onResetFilter,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerLayerRef = useRef(null);
  const draftMarkerRef = useRef(null);
  const hasFitRef = useRef(false);
  const callbacksRef = useRef({ onSelect, onPick, pickMode });

  useEffect(() => {
    callbacksRef.current = { onSelect, onPick, pickMode };
  }, [onSelect, onPick, pickMode]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;

    const map = L.map(containerRef.current, {
      zoomControl: false,
      attributionControl: true,
      minZoom: 3,
      worldCopyJump: true,
    }).setView(DEFAULT_CENTER, 12);

    map.attributionControl.setPrefix(false);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    L.control.zoom({ position: "bottomright" }).addTo(map);

    markerLayerRef.current = L.layerGroup().addTo(map);

    map.on("click", (event) => {
      const callbacks = callbacksRef.current;
      if (callbacks.pickMode) {
        callbacks.onPick({
          lat: event.latlng.lat,
          lng: event.latlng.lng,
        });
      }
    });

    mapRef.current = map;
    const resizeTimer = setTimeout(() => map.invalidateSize(), 60);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
      draftMarkerRef.current = null;
      hasFitRef.current = false;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    reports.forEach((report) => {
      const marker = L.marker([report.latitude, report.longitude], {
        icon: buildIcon(report, report.id === selectedId),
        title: `${report.category} — ${report.status}`,
        riseOnHover: true,
        keyboard: false,
      });
      marker.on("click", () => callbacksRef.current.onSelect(report));
      marker.addTo(layer);
    });

    if (!hasFitRef.current && reports.length > 0) {
      const bounds = L.latLngBounds(
        reports.map((report) => [report.latitude, report.longitude])
      );
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [64, 64], maxZoom: 14, animate: false });
        hasFitRef.current = true;
      }
    }
  }, [reports, selectedId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (draftMarkerRef.current) {
      map.removeLayer(draftMarkerRef.current);
      draftMarkerRef.current = null;
    }

    if (draftLocation) {
      draftMarkerRef.current = L.marker(
        [draftLocation.lat, draftLocation.lng],
        { icon: draftIcon, title: "New report location", keyboard: false }
      )
        .addTo(map)
        .setZIndexOffset(1000);
    }
  }, [draftLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTo) return;
    map.flyTo([flyTo.lat, flyTo.lng], flyTo.zoom ?? 15, { duration: 0.8 });
  }, [flyTo]);

  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.classList.toggle("cl-pick-mode", pickMode);
  }, [pickMode]);

  const filterLabel =
    filter === ALL_CATEGORIES ? "All routes" : filter;
  const heading = totalCount > 0 ? "No signals in this route" : "The grid is quiet";

  return (
    <div className="relative h-[540px] overflow-hidden rounded-3xl border border-white/[0.07] bg-ink-900 shadow-[0_30px_80px_rgba(0,0,0,0.35)] xl:h-[660px]">
      <div ref={containerRef} className="h-full w-full" />

      <div className="pointer-events-none absolute left-4 top-4 z-[500] flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-ink-950/85 px-3.5 py-2.5 shadow-xl backdrop-blur">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400" />
        </span>
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-slate-500">
            Civic grid
          </p>
          <p className="text-xs font-medium text-slate-200">
            {reports.length} signal{reports.length === 1 ? "" : "s"}{" "}
            <span className="text-slate-500">· {filterLabel}</span>
          </p>
        </div>
      </div>

      {pickMode ? (
        <div className="absolute left-1/2 top-4 z-[900] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 animate-fade-up">
          <div className="flex items-center gap-3 rounded-2xl border border-cyan-400/40 bg-ink-950/95 px-4 py-2.5 shadow-[0_12px_40px_rgba(34,211,238,0.16)] backdrop-blur">
            <Crosshair className="h-4 w-4 shrink-0 animate-pulse text-cyan-300" />
            <p className="flex-1 text-[11px] font-medium text-cyan-100">
              Click anywhere on the map to drop the report pin
            </p>
            <button
              type="button"
              onClick={onCancelPick}
              aria-label="Cancel map picking"
              className="focus-ring rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      <div className="pointer-events-none absolute bottom-4 left-4 z-[500] rounded-2xl border border-white/[0.07] bg-ink-950/85 px-3 py-2.5 shadow-xl backdrop-blur">
        <p className="mb-1.5 font-mono text-[8px] uppercase tracking-[0.22em] text-slate-500">
          Signal key
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] text-slate-400">
          <LegendDot className="bg-rose-400 shadow-[0_0_8px_rgba(248,113,113,0.8)]" label="High" />
          <LegendDot className="bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]" label="Medium" />
          <LegendDot className="bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" label="Resolved" />
          <LegendDot className="bg-sky-400" label="Low" />
        </div>
      </div>

      {!loading && reports.length === 0 && !pickMode ? (
        <div className="absolute inset-0 z-[450] flex items-center justify-center p-6">
          <div className="pointer-events-auto w-full max-w-sm animate-fade-up rounded-3xl border border-white/[0.08] bg-ink-950/90 p-6 text-center shadow-2xl backdrop-blur-md">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-cyan-400/20 bg-cyan-400/10">
              <MapPin className="h-5 w-5 text-cyan-300" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-white">
              {totalCount > 0 ? heading : "Be the first signal"}
            </h3>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              {totalCount > 0
                ? "No reports match the selected category yet. Switch routes or file a new observation."
                : "The civic grid is empty. Capture a pothole, broken sign, or sanitation issue to start the map."}
            </p>
            <button
              type="button"
              onClick={totalCount > 0 ? onResetFilter : onOpenReport}
              className="focus-ring mt-4 inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-xs font-semibold text-ink-950 transition hover:bg-cyan-300"
            >
              {totalCount > 0 ? (
                "Show all routes"
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" /> File the first report
                </>
              )}
            </button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="pointer-events-none absolute bottom-4 right-16 z-[500] rounded-full border border-white/[0.08] bg-ink-950/90 px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-slate-400 backdrop-blur">
          Syncing grid…
        </div>
      ) : null}
    </div>
  );
}

function LegendDot({ className, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2 w-2 rounded-full ${className}`} />
      {label}
    </span>
  );
}