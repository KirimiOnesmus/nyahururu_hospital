"use strict";

const express = require("express");
const controller = require("../controllers/publicInformationController");

const router = express.Router();
router.get("/", controller.getPublicInformationIndex);

module.exports = router;
