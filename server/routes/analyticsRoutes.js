"use strict";

const express = require("express");
const { verifyToken, authorizeRoles } = require("../middleware/auth");
const controller = require("../controllers/analyticsController");

const router = express.Router();
router.get("/overview", verifyToken, authorizeRoles("admin", "superadmin"), controller.getOverview);

module.exports = router;
