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
      poruka: req.session.poruka || null,
    });
  } catch (error) {
    console.error("Greška pri dohvaćanju korisnikovih konferencija:", error);

    // Vraca HTTP 500 ako dohvacanje iz baze nije uspjelo
    res.status(500).send("Došlo je do greške pri dohvaćanju konferencija.");
  }
});

// Prikaz obrasca za slanje zathjeva za novu konferenciju
router.get("/zahtjev-konferencija", requireAuth, (req,res) => {
  res.render("zahtjev-konferencija", {
    vrijednosti: {},
    greske: {},
    poruka: null
  });
});

router.post("/zahtjev-konferencija", requireAuth, async (req, res) => {
  try {
    const {vrijednosti, greske} = await conferenceService.posaljiZahtjev(req.body, req.user.user_id);
    
    if (Object.keys(greske).length > 0) {
      return res.status(400).render("zahtjev-konferencija", {
        vrijednosti,
        greske,
        poruka: null,
      });
    }

    req.session.poruka = "Podaci su ispravni, ali se jos ne spremaju." // OVO TREBA IZMJENITI I NADODATI KADA SE PODATCI SPREME NA BAZI!!
    res.redirect("/moje-konferencije");
  } catch (error) {
    console.error("Greška pri slanju zahtjeva za konferenciju:", error);
    res.status(500).send("Došlo je do greške pri slanju zahtjeva.")
  }
})

module.exports = router;
