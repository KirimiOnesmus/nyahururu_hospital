"use strict";

require("dotenv").config();

const { Op } = require("sequelize");
const {
  sequelize,
  Feedback,
  FraudReport,
  StaffReminderDelivery,
  User,
} = require("../sequelize/models");
const email = require("../utils/emailServices");
const logger = require("../utils/logger");

const positiveNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const OVERDUE_AFTER_HOURS = positiveNumber(process.env.FEEDBACK_REMINDER_AFTER_HOURS, 24);
const REMINDER_INTERVAL_HOURS = positiveNumber(process.env.FEEDBACK_REMINDER_INTERVAL_HOURS, 24);
const RETRY_INTERVAL_MINUTES = positiveNumber(process.env.FEEDBACK_REMINDER_RETRY_MINUTES, 15);

const WORK_QUEUES = [
  {
    resourceType: "feedback",
    label: "Feedback submission",
    dashboardPath: (id) => `/dashboard/feedback?reminderItem=${encodeURIComponent(id)}`,
    model: Feedback,
    where: { status: { [Op.ne]: "handled" } },
  },
  {
    resourceType: "fraud_report",
    label: "Reported issue",
    dashboardPath: (id) => `/dashboard/fraud?reminderItem=${encodeURIComponent(id)}`,
    model: FraudReport,
    where: { status: "pending" },
  },
];

const claimDelivery = async ({ resourceType, resourceId, recipientId }, now) =>
  sequelize.transaction(async (transaction) => {
    const [delivery] = await StaffReminderDelivery.findOrCreate({
      where: { resourceType, resourceId, recipientId },
      defaults: { lastAttemptAt: null, lastSentAt: null, failureCount: 0 },
      transaction,
    });
    const lockedDelivery = await StaffReminderDelivery.findByPk(delivery.id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    const reminderIntervalMs = REMINDER_INTERVAL_HOURS * 60 * 60 * 1000;
    const retryIntervalMs = RETRY_INTERVAL_MINUTES * 60 * 1000;
    if (lockedDelivery.lastSentAt && now - new Date(lockedDelivery.lastSentAt) < reminderIntervalMs) {
      return null;
    }
    if (lockedDelivery.lastAttemptAt && now - new Date(lockedDelivery.lastAttemptAt) < retryIntervalMs) {
      return null;
    }

    lockedDelivery.lastAttemptAt = now;
    await lockedDelivery.save({ transaction });
    return lockedDelivery.id;
  });

const recordDeliverySuccess = async (deliveryId, now) => {
  await StaffReminderDelivery.update(
    { lastSentAt: now, failureCount: 0 },
    { where: { id: deliveryId } },
  );
};

const recordDeliveryFailure = async (deliveryId, now) => {
  const delivery = await StaffReminderDelivery.findByPk(deliveryId);
  if (!delivery) return;
  delivery.failureCount += 1;
  delivery.lastFailureAt = now;
  await delivery.save();
};

const sendQueueReminders = async (queue, recipients, overdueBefore, now, stats) => {
  const records = await queue.model.findAll({
    where: {
      ...queue.where,
      createdAt: { [Op.lte]: overdueBefore },
    },
    attributes: ["id", "createdAt"],
    order: [["createdAt", "ASC"]],
  });

  for (const record of records) {
    for (const recipient of recipients) {
      let deliveryId;
      try {
        deliveryId = await claimDelivery({
          resourceType: queue.resourceType,
          resourceId: record.id,
          recipientId: recipient.id,
        }, now);
        if (!deliveryId) {
          stats.skipped += 1;
          continue;
        }

        const result = await email.sendUnresolvedWorkReminder({
          email: recipient.email,
          recipientName: recipient.firstName || recipient.name,
          workType: queue.label,
          workId: record.id,
          dashboardPath: queue.dashboardPath(record.id),
          submittedAt: record.createdAt,
        });
        if (!result) throw new Error("Email service did not send the reminder");

        await recordDeliverySuccess(deliveryId, now);
        stats.sent += 1;
      } catch (error) {
        stats.failed += 1;
        if (deliveryId) {
          try {
            await recordDeliveryFailure(deliveryId, now);
          } catch (trackingError) {
            logger.error({
              resourceType: queue.resourceType,
              resourceId: record.id,
              recipientId: recipient.id,
              errorName: trackingError.name,
            }, "Could not record failed reminder delivery");
          }
        }
        logger.warn({
          resourceType: queue.resourceType,
          resourceId: record.id,
          recipientId: recipient.id,
          errorName: error.name,
        }, "Reminder email delivery failed");
      }
    }
  }
}

const run = async ({ closeConnection = true } = {}) => {
  const startedAt = Date.now();
  const stats = { sent: 0, skipped: 0, failed: 0, candidates: 0 };

  try {
    await sequelize.authenticate();
    const now = new Date();
    const overdueBefore = new Date(now.getTime() - OVERDUE_AFTER_HOURS * 60 * 60 * 1000);
    const recipients = await User.findAll({
      where: {
        isActive: true,
        role: { [Op.in]: ["admin", "superadmin", "communication"] },
      },
      attributes: ["id", "email", "firstName", "name", "role"],
      order: [["id", "ASC"]],
    });

    if (recipients.length === 0) {
      logger.warn("Feedback reminder job found no active admin or communication recipients");
      return stats;
    }

    for (const queue of WORK_QUEUES) {
      const count = await queue.model.count({
        where: { ...queue.where, createdAt: { [Op.lte]: overdueBefore } },
      });
      stats.candidates += count;
      await sendQueueReminders(queue, recipients, overdueBefore, now, stats);
    }

    logger.info({ ...stats, elapsedMs: Date.now() - startedAt }, "Feedback reminder job completed");
    return stats;
  } catch (error) {
    logger.error({ err: error }, "Feedback reminder job failed");
    if (require.main === module) process.exitCode = 1;
    else throw error;
    return stats;
  } finally {
    if (closeConnection) await sequelize.close();
  }
};

module.exports = { run };

if (require.main === module) run();
