"use strict";

const { crawlPublicInformation } = require("../services/publicInformationCrawler");

exports.getPublicInformationIndex = async (_req, res, next) => {
  try {
    const index = await crawlPublicInformation();
    res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    return res.json(index);
  } catch (error) {
    return next(error);
  }
};
