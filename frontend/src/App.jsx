import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { api } from "./api";
import { ALL_CATEGORIES } from "./utils";
import Header from "./components/Header";
import KpiBar from "./components/KpiBar";
import CivicMap from "./components/CivicMap";
import ReportFeed from "./components/ReportFeed";
import ReportDetail from "./components/ReportDetail";
import ReportDrawer from "./components/ReportDrawer";
import Toasts from "./components/Toasts";

export default function App() {
  const [reports, setReports] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [online, setOnline] = useState(true);
  const [filter, setFilter] = useState(ALL_CATEGORIES);
  const [selectedId, setSelectedId] = useState(() => {
    const raw = new URLSearchParams(window.location.search).get("report");
    return raw && /^\d+$/.test(raw) ? Number(raw) : null;
  });
  const [updatingId, setUpdatingId] = useState(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draftLocation, setDraftLocation] = useState(null);
  const [locationOrigin, setLocationOrigin] = useState(null);
  const [pickMode, setPickMode] = useState(false);

  const [flyTo, setFlyTo] = useState(null);
  const [toasts, setToasts] = useState([]);

  const pushToast = useCallback((message, type = "success") => {
    const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setToasts((previous) => [...previous.slice(-2), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((previous) => previous.filter((toast) => toast.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((previous) => previous.filter((toast) => toast.id !== id));
  }, []);

  const loadData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const [reportList, statsData] = await Promise.all([
        api.getReports(),
        api.getStats(),
      ]);
      setReports(reportList);
      setStats(statsData);
      setOnline(true);
      setError("");
    } catch (requestError) {
      setOnline(false);
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const timer = setInterval(() => loadData({ silent: true }), 30000);
    return () => clearInterval(timer);
  }, [loadData]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (selectedId == null) url.searchParams.delete("report");
    else url.searchParams.set("report", String(selectedId));
    window.history.replaceState(null, "", url);
  }, [selectedId]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await loadData({ silent: true });
    setRefreshing(false);
  }, [loadData]);

  const categories = useMemo(() => {
    const counts = {};
    reports.forEach((report) => {
      counts[report.category] = (counts[report.category] || 0) + 1;
    });
    Object.entries(stats?.by_category ?? {}).forEach(([name, count]) => {
      counts[name] = count;
    });
    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [reports, stats]);

  const filteredReports = useMemo(
    () =>
      filter === ALL_CATEGORIES
        ? reports
        : reports.filter((report) => report.category === filter),
    [reports, filter]
  );

  const selectedReport =
    reports.find((report) => report.id === selectedId) || null;

  const handleSelect = useCallback((report) => {
    setSelectedId(report.id);
    setFlyTo({
      lat: report.latitude,
      lng: report.longitude,
      zoom: 16,
      key: Date.now(),
    });
  }, []);

  const handleLocationChange = useCallback((nextLocation) => {
    setDraftLocation(nextLocation);
    setLocationOrigin("gps");
  }, []);

  const openDrawer = useCallback(() => {
    setDraftLocation(null);
    setLocationOrigin(null);
    setPickMode(false);
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    setPickMode(false);
  }, []);

  const handleMapPick = useCallback(
    ({ lat, lng }) => {
      setDraftLocation({ lat, lng });
      setLocationOrigin("map");
      setPickMode(false);
      pushToast("Pin placed on the map. Review the coordinates and file.", "info");
    },
    [pushToast]
  );

  const handleCreated = useCallback(
    (report) => {
      setReports((previous) => [
        report,
        ...previous.filter((item) => item.id !== report.id),
      ]);
      setSelectedId(report.id);
      setFilter(ALL_CATEGORIES);
      setDrawerOpen(false);
      setPickMode(false);
      setDraftLocation(null);
      setLocationOrigin(null);
      setFlyTo({
        lat: report.latitude,
        lng: report.longitude,
        zoom: 16,
        key: Date.now(),
      });
      pushToast(
        `Report #${report.id} filed and routed to ${report.department}.`,
        "success"
      );
      api
        .getStats()
        .then(setStats)
        .catch(() => {});
    },
    [pushToast]
  );

  const handleStatusChange = useCallback(
    async (report, status) => {
      if (report.status === status) return;
      setUpdatingId(report.id);
      try {
        const updated = await api.updateStatus(report.id, status);
        setReports((previous) =>
          previous.map((item) => (item.id === updated.id ? updated : item))
        );
        const nextStats = await api.getStats();
        setStats(nextStats);
        pushToast(`Report #${report.id} marked ${status}.`, "success");
      } catch (statusError) {
        pushToast(statusError.message, "error");
      } finally {
        setUpdatingId(null);
      }
    },
    [pushToast]
  );

  return (
    <div className="min-h-screen">
      <Header online={online} onOpenReport={openDrawer} />

      <main className="mx-auto w-full max-w-[1600px] px-4 pb-10 pt-5 sm:px-6 lg:px-8">
        {error ? (
          <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-rose-500/20 bg-rose-500/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
              <div>
                <p className="text-xs font-semibold text-rose-200">
                  API connection lost
                </p>
                <p className="mt-0.5 text-[10px] leading-relaxed text-rose-200/70">
                  {error}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={refresh}
              className="focus-ring inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-400/25 bg-rose-400/10 px-3 py-2 text-[10px] font-medium text-rose-200 transition hover:bg-rose-400/15"
            >
              <RefreshCw className="h-3 w-3" /> Retry connection
            </button>
          </div>
        ) : null}

        <KpiBar
          stats={stats}
          categories={categories}
          filter={filter}
          onFilterChange={setFilter}
        />

        <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
          <CivicMap
            reports={filteredReports}
            totalCount={stats?.total ?? reports.length}
            filter={filter}
            loading={loading}
            selectedId={selectedId}
            onSelect={handleSelect}
            draftLocation={drawerOpen ? draftLocation : null}
            pickMode={pickMode}
            onPick={handleMapPick}
            onCancelPick={() => setPickMode(false)}
            flyTo={flyTo}
            onOpenReport={openDrawer}
            onResetFilter={() => setFilter(ALL_CATEGORIES)}
          />

          <aside className="panel flex h-[540px] flex-col overflow-hidden xl:h-[660px]">
            {selectedReport ? (
              <ReportDetail
                report={selectedReport}
                onClose={() => setSelectedId(null)}
                onStatusChange={handleStatusChange}
                updating={updatingId === selectedReport.id}
              />
            ) : (
              <ReportFeed
                reports={filteredReports}
                totalCount={stats?.total ?? reports.length}
                loading={loading}
                refreshing={refreshing}
                onRefresh={refresh}
                onSelect={handleSelect}
                onOpenReport={openDrawer}
              />
            )}
          </aside>
        </div>

        <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.04] pt-4 font-mono text-[8px] uppercase tracking-[0.16em] text-slate-600">
          <span>Civic Lens · MobileNetV2 + native PyTorch Grad-CAM</span>
          <span>OpenStreetMap · FastAPI · SQLite</span>
        </footer>
      </main>

      {drawerOpen ? (
        <ReportDrawer
          onClose={closeDrawer}
          onCreated={handleCreated}
          location={draftLocation}
          onLocationChange={handleLocationChange}
          locationOrigin={locationOrigin}
          pickMode={pickMode}
          onTogglePick={() => setPickMode((previous) => !previous)}
        />
      ) : null}

      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}