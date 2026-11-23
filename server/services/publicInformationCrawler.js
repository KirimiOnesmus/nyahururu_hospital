"use strict";

const { Service, AmbulanceService } = require("../sequelize/models");
const { getPublicResearchStats } = require("./researchService");
const logger = require("../utils/logger");

const REFRESH_INTERVAL_MS = 5 * 60 * 1000;
let cachedIndex = [];
let crawledAt = null;
let refreshPromise = null;

function makeRecord({ type, title, text, path, keywords = [] }) {
  const content = [title, text].filter(Boolean).join(" — ").replace(/\s+/g, " ").trim();
  if (!content) return null;
  return { type, title, content, path, keywords };
}

async function crawlPublicInformation({ force = false } = {}) {
  const fresh = crawledAt && Date.now() - crawledAt < REFRESH_INTERVAL_MS;
  if (!force && fresh) return { records: cachedIndex, crawledAt };
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      // Keep this crawler deliberately narrow: only published catalogue rows
      // and aggregate research statistics are public sources. Never query
      // accounts, submissions, feedback, reviews, or operational logs here.
      const [services, ambulanceOptions, researchStats] = await Promise.all([
        Service.findAll({
          where: { isPublished: true },
          attributes: ["id", "name", "division", "category", "description"],
          order: [["sortOrder", "ASC"], ["name", "ASC"]],
        }),
        AmbulanceService.findAll({
          where: { isActive: true },
          attributes: ["id", "name", "description"],
          order: [["sortOrder", "ASC"], ["name", "ASC"]],
        }),
        getPublicResearchStats(),
      ]);

      const serviceRecords = services.map((service) => {
        const record = service.get({ plain: true });
        return makeRecord({
          type: "service",
          title: record.name,
          text: [record.division, record.category, record.description].filter(Boolean).join(". "),
          path: "/services",
          keywords: ["hospital", "service", "department", "care"],
        });
      });
      const ambulanceRecords = ambulanceOptions.map((service) => {
        const record = service.get({ plain: true });
        return makeRecord({
          type: "ambulance-service",
          title: record.name,
          text: record.description,
          path: "/ambulance-services",
          keywords: ["ambulance", "transport", "service"],
        });
      });
      const statsContent = [
        Number.isFinite(Number(researchStats?.protocolsReviewed)) ? `${researchStats.protocolsReviewed} protocols in review or beyond` : null,
        Number.isFinite(Number(researchStats?.researchers)) ? `${researchStats.researchers} active researchers` : null,
        Number.isFinite(Number(researchStats?.approvalsIssued)) ? `${researchStats.approvalsIssued} approvals issued` : null,
      ].filter(Boolean).join("; ");
      const researchRecord = makeRecord({
        type: "research-information",
        title: "Public research portal statistics",
        text: statsContent ? `Aggregate public research portal figures: ${statsContent}.` : "Research portal information is available on the public research page.",
        path: "/research",
        keywords: ["research", "statistics", "protocols", "researchers", "approvals", "ethics", "review"],
      });

      cachedIndex = [...serviceRecords, ...ambulanceRecords, researchRecord].filter(Boolean);
      crawledAt = new Date().toISOString();
      return { records: cachedIndex, crawledAt };
    } catch (error) {
      logger.warn({ errorName: error.name }, "Public information crawl failed");
      if (crawledAt) return { records: cachedIndex, crawledAt };
      throw error;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

module.exports = { crawlPublicInformation };
