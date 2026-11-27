"use strict";

const crypto = require("crypto");

const ANALYTICS_SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
const TOKEN_AUDIENCE = "https://oauth2.googleapis.com/token";
const DATA_API_BASE = "https://analyticsdata.googleapis.com/v1beta";
const CACHE_MS = 5 * 60 * 1000;

let cachedToken = null;
let cachedTokenExpiresAt = 0;
let cachedReport = null;
let cachedReportKey = "";
let cachedReportExpiresAt = 0;
const reportPromises = new Map();

const base64Url = (value) => Buffer.from(value).toString("base64url");

const getConfiguration = () => ({
  propertyId: process.env.GA4_PROPERTY_ID?.trim(),
  clientEmail: process.env.GA4_SERVICE_ACCOUNT_EMAIL?.trim(),
  privateKey: process.env.GA4_PRIVATE_KEY?.replace(/\\n/g, "\n").trim(),
});

const isConfigured = () => {
  const { propertyId, clientEmail, privateKey } = getConfiguration();
  return Boolean(propertyId && clientEmail && privateKey);
};

async function getAccessToken() {
  if (cachedToken && Date.now() < cachedTokenExpiresAt - 60_000) return cachedToken;

  const { clientEmail, privateKey } = getConfiguration();
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64Url(JSON.stringify({
    iss: clientEmail,
    scope: ANALYTICS_SCOPE,
    aud: TOKEN_AUDIENCE,
    iat: now,
    exp: now + 3600,
  }));
  const signingInput = `${header}.${claims}`;
  const signature = crypto.sign("RSA-SHA256", Buffer.from(signingInput), privateKey).toString("base64url");
  const assertion = `${signingInput}.${signature}`;
  const response = await fetch(TOKEN_AUDIENCE, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) throw Object.assign(new Error("Google Analytics authentication failed."), { status: response.status });
  const tokenResponse = await response.json();
  if (!tokenResponse.access_token) throw new Error("Google Analytics did not return an access token.");
  cachedToken = tokenResponse.access_token;
  cachedTokenExpiresAt = Date.now() + Number(tokenResponse.expires_in || 3600) * 1000;
  return cachedToken;
}

async function runReport(propertyId, request) {
  const accessToken = await getAccessToken();
  const response = await fetch(`${DATA_API_BASE}/properties/${encodeURIComponent(propertyId)}:runReport`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) throw Object.assign(new Error("Google Analytics report request failed."), { status: response.status });
  return response.json();
}

function parseRows(report, dimensionNames, metricNames) {
  return (report?.rows || []).map((row) => ({
    dimensions: Object.fromEntries(dimensionNames.map((name, index) => [name, row.dimensionValues?.[index]?.value ?? ""])),
    metrics: Object.fromEntries(metricNames.map((name, index) => [name, Number(row.metricValues?.[index]?.value || 0)])),
  }));
}

async function buildReport({ startDate, endDate }) {
  const { propertyId } = getConfiguration();
  const dateRanges = [{ startDate, endDate }];
  const [summary, trend, pages, channels, devices] = await Promise.all([
    runReport(propertyId, {
      dateRanges,
      metrics: ["totalUsers", "sessions", "screenPageViews", "engagedSessions", "engagementRate", "averageSessionDuration"].map((name) => ({ name })),
    }),
    runReport(propertyId, {
      dateRanges,
      dimensions: [{ name: "date" }],
      metrics: ["sessions", "screenPageViews", "totalUsers"].map((name) => ({ name })),
      orderBys: [{ dimension: { dimensionName: "date" } }],
      limit: 93,
    }),
    runReport(propertyId, {
      dateRanges,
      dimensions: [{ name: "pagePath" }],
      metrics: ["screenPageViews", "sessions"].map((name) => ({ name })),
      orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
      limit: 10,
    }),
    runReport(propertyId, {
      dateRanges,
      dimensions: [{ name: "sessionDefaultChannelGroup" }],
      metrics: [{ name: "sessions" }],
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      limit: 8,
    }),
    runReport(propertyId, {
      dateRanges,
      dimensions: [{ name: "deviceCategory" }],
      metrics: [{ name: "sessions" }],
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      limit: 5,
    }),
  ]);

  const summaryMetrics = summary.rows?.[0]?.metricValues || [];
  return {
    configured: true,
    dateRange: { startDate, endDate },
    summary: {
      users: Number(summaryMetrics[0]?.value || 0),
      sessions: Number(summaryMetrics[1]?.value || 0),
      pageViews: Number(summaryMetrics[2]?.value || 0),
      engagedSessions: Number(summaryMetrics[3]?.value || 0),
      engagementRate: Number(summaryMetrics[4]?.value || 0),
      averageSessionDuration: Number(summaryMetrics[5]?.value || 0),
    },
    trend: parseRows(trend, ["date"], ["sessions", "screenPageViews", "totalUsers"]),
    pages: parseRows(pages, ["pagePath"], ["screenPageViews", "sessions"]),
    channels: parseRows(channels, ["sessionDefaultChannelGroup"], ["sessions"]),
    devices: parseRows(devices, ["deviceCategory"], ["sessions"]),
    refreshedAt: new Date().toISOString(),
  };
}

async function getAnalyticsReport({ startDate, endDate }) {
  if (!isConfigured()) return { configured: false };
  const key = `${process.env.GA4_PROPERTY_ID}:${startDate}:${endDate}`;
  if (cachedReport && cachedReportKey === key && Date.now() < cachedReportExpiresAt) return cachedReport;
  if (reportPromises.has(key)) return reportPromises.get(key);

  const reportPromise = buildReport({ startDate, endDate })
    .then((report) => {
      cachedReport = report;
      cachedReportKey = key;
      cachedReportExpiresAt = Date.now() + CACHE_MS;
      return report;
    })
    .finally(() => { reportPromises.delete(key); });
  reportPromises.set(key, reportPromise);
  return reportPromise;
}

module.exports = { getAnalyticsReport, isConfigured };
