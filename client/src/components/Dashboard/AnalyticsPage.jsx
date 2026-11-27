import { useCallback, useEffect, useState } from "react";
import api from "../../api/axios";

const dateString = (date) => date.toISOString().slice(0, 10);
const initialRange = (days) => {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - days + 1);
  return { startDate: dateString(start), endDate: dateString(end) };
};
const number = (value) => new Intl.NumberFormat().format(Number(value || 0));
const duration = (value) => {
  const seconds = Math.round(Number(value || 0));
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
};
const percent = (value) => `${(Number(value || 0) * 100).toFixed(1)}%`;

function DataList({ title, rows, dimension, metric }) {
  const max = Math.max(1, ...(rows || []).map((row) => row.metrics?.[metric] || 0));
  return <section className="rounded-2xl border border-line bg-surface p-5">
    <h2 className="mb-4 text-base font-semibold text-ink">{title}</h2>
    {!rows?.length ? <p className="text-sm text-ink-muted">No data for this period.</p> : <ul className="space-y-3">
      {rows.map((row) => <li key={row.dimensions?.[dimension]}>
        <div className="mb-1 flex justify-between gap-3 text-sm"><span className="truncate text-ink">{row.dimensions?.[dimension] || "(not set)"}</span><span className="shrink-0 font-medium text-ink">{number(row.metrics?.[metric])}</span></div>
        <div className="h-1.5 overflow-hidden rounded-full bg-canvas"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(2, (row.metrics?.[metric] || 0) / max * 100)}%` }} /></div>
      </li>)}
    </ul>}
  </section>;
}

export default function AnalyticsPage() {
  const [range, setRange] = useState(() => initialRange(28));
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await api.get("/analytics/overview", { params: range });
      setReport(response.data?.data || response.data);
    } catch (err) { setError(err.response?.data?.message || "Could not load website analytics."); }
    finally { setLoading(false); }
  }, [range]);
  useEffect(() => { load(); }, [load]);

  return <div className="mx-auto max-w-7xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-sm font-medium text-primary">Administration</p><h1 className="mt-1 text-2xl font-bold text-ink">Website analytics</h1><p className="mt-1 text-sm text-ink-muted">Aggregate visits to public pages, provided by Google Analytics 4.</p></div>
      <div className="flex flex-wrap items-center gap-2">
        {[7, 28, 90].map((days) => <button key={days} onClick={() => setRange(initialRange(days))} className="min-h-10 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:bg-canvas">{days} days</button>)}
        <button onClick={load} className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover">Refresh</button>
      </div>
    </header>
    {loading && <p className="text-sm text-ink-muted">Loading analytics…</p>}
    {error && !loading && <div role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">{error}</div>}
    {!loading && report?.configured === false && <section className="rounded-2xl border border-line bg-surface p-6">
      <h2 className="text-lg font-semibold text-ink">Google Analytics is not configured yet</h2>
      <p className="mt-2 text-sm text-ink-muted">Set <code>VITE_GA4_MEASUREMENT_ID</code> for the public site and <code>GA4_PROPERTY_ID</code>, <code>GA4_SERVICE_ACCOUNT_EMAIL</code>, and <code>GA4_PRIVATE_KEY</code> on the API server. Grant the service account Viewer access to the GA4 property and enable the Google Analytics Data API.</p>
    </section>}
    {!loading && report?.configured && <>
      <p className="text-xs text-ink-muted">{report.dateRange?.startDate} to {report.dateRange?.endDate} · Updated {report.refreshedAt ? new Date(report.refreshedAt).toLocaleString() : "recently"}</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[["Users", number(report.summary?.users)], ["Sessions", number(report.summary?.sessions)], ["Page views", number(report.summary?.pageViews)], ["Engagement rate", percent(report.summary?.engagementRate)], ["Average session", duration(report.summary?.averageSessionDuration)]].map(([label, value]) => <article key={label} className="rounded-2xl border border-line bg-surface p-5"><p className="text-sm text-ink-muted">{label}</p><p className="mt-2 text-2xl font-bold text-ink">{value}</p></article>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <DataList title="Top public pages" rows={report.pages} dimension="pagePath" metric="screenPageViews" />
        <DataList title="Traffic channels" rows={report.channels} dimension="sessionDefaultChannelGroup" metric="sessions" />
        <DataList title="Devices" rows={report.devices} dimension="deviceCategory" metric="sessions" />
        <section className="rounded-2xl border border-line bg-surface p-5"><h2 className="mb-4 text-base font-semibold text-ink">Daily sessions</h2><div className="flex h-40 items-end gap-1" aria-label="Daily session trend">{(report.trend || []).map((row) => { const max = Math.max(1, ...report.trend.map((item) => item.metrics?.sessions || 0)); return <div key={row.dimensions.date} className="min-w-1 flex-1 rounded-t bg-primary/80" title={`${row.dimensions.date}: ${number(row.metrics.sessions)} sessions`} style={{ height: `${Math.max(2, (row.metrics.sessions || 0) / max * 100)}%` }} />; })}</div><p className="mt-2 text-xs text-ink-muted">One bar per day in the selected date range.</p></section>
      </div>
    </>}
  </div>;
}
