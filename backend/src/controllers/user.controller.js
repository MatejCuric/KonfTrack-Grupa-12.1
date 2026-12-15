const express = require("express");
const router = express.Router();

// Middleware za provjeru prijave korisnika
const { requireAuth } = require("../middleware/auth.middleware");

// Servis za dohvacanje podataka o konferencijama
const conferenceService = require("../services/conference.service");

// Prikaz konferencija kojima upravlja prijavljeni predsjednik
router.get("/moje-konferencije", requireAuth, async (req, res) => {
  try {
    // Dohvaca konferencije kojima upravlja trenutno prijavljeni korisnik
    const konferencije =
      await conferenceService.dohvatiKonferencijePredsjednika(req.user.user_id);

    // Prikazuje EJS stranicu i prosljedjuje joj dohvacene konferencije i prijavljenog korisnika
    res.render("moje-konferencije", {
      konferencije,
      currentUser: req.user,
    });
  } catch (error) {
    console.error("Greška pri dohvaćanju korisnikovih konferencija:", error);

    // Vraca HTTP 500 ako dohvacanje iz baze nije uspjelo
    res.status(500).send("Došlo je do greške pri dohvaćanju konferencija.");
  }
});

// Prikaz korisnikovih recenzija
router.get("/moje-recenzije", requireAuth, (req, res) => {
  res.render("moje-recenzije");
});

module.exports = router;
