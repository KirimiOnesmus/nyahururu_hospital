import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useCookieConsent } from "../cookies/CookieConsentContext";

const measurementId = import.meta.env.VITE_GA4_MEASUREMENT_ID;
const PRIVATE_PATH = /^\/(dashboard|research\/dashboard|hmis|reset-password|forgot-password|verify-email|apply)(\/|$)/;

function safePath(pathname) {
  if (PRIVATE_PATH.test(pathname)) return null;
  return pathname
    .replace(/^\/(news|services|doctors|apply)\/[^/]+/, "/$1/:id")
    .slice(0, 180);
}

export default function GoogleAnalytics() {
  const location = useLocation();
  const { consent } = useCookieConsent();
  const allowed = Boolean(measurementId && consent?.categories?.analytics === true);

  useEffect(() => {
    const denied = { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };
    if (!allowed) {
      window.gtag?.("consent", "update", denied);
      return;
    }

    const path = safePath(location.pathname);
    if (!path) {
      window.gtag?.("consent", "update", denied);
      return;
    }

    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function gtag() { window.dataLayer.push(arguments); };
    window.gtag("consent", "default", denied);
    window.gtag("consent", "update", { ...denied, analytics_storage: "granted" });

    if (!document.querySelector(`script[data-ga4="${measurementId}"]`)) {
      const script = document.createElement("script");
      script.async = true;
      script.dataset.ga4 = measurementId;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
      document.head.appendChild(script);
      window.gtag("js", new Date());
      window.gtag("config", measurementId, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      });
    } else {
      window.gtag("consent", "update", { ...denied, analytics_storage: "granted" });
    }

    window.gtag("event", "page_view", {
      page_location: `${window.location.origin}${path}`,
      page_path: path,
      page_referrer: safePath(new URL(document.referrer || window.location.origin).pathname) || "",
    });
  }, [allowed, location.pathname]);

  return null;
}
