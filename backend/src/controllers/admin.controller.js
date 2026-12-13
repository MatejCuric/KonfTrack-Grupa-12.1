const express = require("express");
const router = express.Router();

const { requireAdmin } = require("../middleware/auth.middleware");

// Administratorska stranica
router.get("/admin", requireAdmin, (req, res) => {
  res.render("admin");
});

// Administratorska statistika
router.get("/statistika", requireAdmin, (req, res) => {
  res.render("statistika");
});

module.exports = router;
