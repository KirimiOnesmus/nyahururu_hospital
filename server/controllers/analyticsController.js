"use strict";

const { z } = require("zod");
const { AppError, asyncHandler, sendSuccess } = require("../utils/appError");
const logger = require("../utils/logger");
const { getAnalyticsReport } = require("../services/ga4AnalyticsService");

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const querySchema = z.object({ startDate: dateSchema, endDate: dateSchema });

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

exports.getOverview = asyncHandler(async (req, res) => {
  const today = new Date();
  const defaultEnd = formatDate(today);
  const defaultStartDate = new Date(today);
  defaultStartDate.setUTCDate(defaultStartDate.getUTCDate() - 27);
  const parsed = querySchema.safeParse({
    startDate: req.query.startDate || formatDate(defaultStartDate),
    endDate: req.query.endDate || defaultEnd,
  });
  if (!parsed.success) throw new AppError("Enter start and end dates in YYYY-MM-DD format.", 400);

  const { startDate, endDate } = parsed.data;
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || formatDate(start) !== startDate || formatDate(end) !== endDate) {
    throw new AppError("The selected date range is invalid.", 400);
  }
  const dayCount = Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
  if (dayCount < 1 || dayCount > 366) throw new AppError("Choose a date range of up to 366 days.", 400);

  try {
    const report = await getAnalyticsReport({ startDate, endDate });
    return sendSuccess(res, 200, "Website analytics loaded.", report);
  } catch (error) {
    logger.warn({ status: error.status || null }, "Google Analytics report could not be loaded");
    throw new AppError("Google Analytics is temporarily unavailable. Please try again later.", 503);
  }
});
