const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();
const { login, logout, refresh, me, contactAdministrator } = require("../controllers/authController");
const { createUser } = require("../controllers/userController");
const { verifyToken, authorizeRoles } = require("../middleware/auth");

const contactAdministratorLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many contact requests. Please try again later." },
});


router.post("/register", verifyToken, authorizeRoles("admin", "it"), createUser);

router.post("/contact-administrator", contactAdministratorLimiter, contactAdministrator);
router.post("/login", login);
router.post("/logout", verifyToken, logout);
router.post("/refresh", refresh);
router.get("/me", verifyToken, me);

module.exports = router;
