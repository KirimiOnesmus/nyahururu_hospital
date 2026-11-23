const express = require('express');
const rateLimit = require('express-rate-limit');
const { createRateLimitHandler, isSuperadminRequest } = require('../middleware/rateLimitHandler');
const router = express.Router();
const {
  submitFraudReport,
  getAllFraudReports,
  getFraudReportById,
  updateFraudStatus,
  deleteFraudReport
} = require('../controllers/fraudController');

const { verifyToken, authorizeRoles } = require('../middleware/auth');
const { validate, fraudReportSchema } = require('../utils/validators');

const submitLimiter = rateLimit({
  skip: isSuperadminRequest,
  windowMs: 15 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler("Too many reports submitted. Please try again later."),
});

router.post('/', submitLimiter, validate(fraudReportSchema), submitFraudReport);

router.get('/', verifyToken, authorizeRoles('admin', 'superadmin', 'communication', 'it'), getAllFraudReports);

router.get('/:id', verifyToken, authorizeRoles('admin', 'superadmin', 'communication', 'it'), getFraudReportById);

router.put('/:id/status', verifyToken, authorizeRoles('admin', 'superadmin', 'communication', 'it'), updateFraudStatus);


router.delete('/:id', verifyToken, authorizeRoles('admin'), deleteFraudReport);

module.exports = router;
