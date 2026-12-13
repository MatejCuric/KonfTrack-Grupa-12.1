const express = require("express");
const router = express.Router();

const { requireAuth } = require("../middleware/auth.middleware");

// Prikaz korisnikovih konferencija
router.get("/moje-konferencije", requireAuth, (req, res) => {
  res.render("moje-konferencije");
});

// Prikaz korisnikovih recenzija
router.get("/moje-recenzije", requireAuth, (req, res) => {
  res.render("moje-recenzije");
});

module.exports = router;
