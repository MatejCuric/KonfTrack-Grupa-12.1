const express = require("express");
const router = express.Router();

const invitationService = require("../services/invitation.service");
const conferenceModel = require("../models/conference.model");

const { requireAuth } = require("../middleware/auth.middleware");

// Provjera je li prijavljeni korisnik predsjednik odabrane konferencije
async function requireConferencePresident(req, res, next) {
  try {
    const konferencija = await conferenceModel.dohvatiKonferencijuPoId(
      req.params.conferenceId,
    );

    if (!konferencija) {
      return res.status(404).send("Konferencija ne postoji.");
    }

    if (Number(konferencija.predsjednik_id) !== Number(req.user.user_id)) {
      return res
        .status(403)
        .send("Samo predsjednik ove konferencije može upravljati pozivima.");
    }

    req.konferencija = konferencija;

    next();
  } catch (error) {
    next(error);
  }
}

// Pregled poziva i obrazac za pozivanje recenzenata
router.get(
  "/konferencije/:conferenceId/pozivi",
  requireAuth,
  requireConferencePresident,
  async (req, res) => {
    try {
      const pozivi = await invitationService.dohvatiPoziveKonferencije(
        req.params.conferenceId,
      );

      res.render("pozivi-recenzenti", {
        konferencija: req.konferencija,
        pozivi,
        greska: null,
        uspjeh: req.query.poslano === "1",
      });
    } catch (error) {
      console.error("Greška pri dohvaćanju poziva:", error);

      res.status(500).send("Došlo je do greške pri dohvaćanju poziva.");
    }
  },
);

// Slanje poziva recenzentu
router.post(
  "/konferencije/:conferenceId/pozivi",
  requireAuth,
  requireConferencePresident,
  async (req, res) => {
    try {
      const email = req.body.email?.trim();
      const ime = req.body.ime?.trim() || null;

      // Osnovna provjera e-mail adrese
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error("Unesite ispravnu e-mail adresu.");
      }

      await invitationService.posaljiPoziv({
        conferenceId: req.params.conferenceId,
        poslaoId: req.user.user_id,
        email,
        ime,
      });

      res.redirect(`/konferencije/${req.params.conferenceId}/pozivi?poslano=1`);
    } catch (error) {
      console.error("Greška pri slanju poziva:", error);

      const pozivi = await invitationService.dohvatiPoziveKonferencije(
        req.params.conferenceId,
      );

      res.status(400).render("pozivi-recenzenti", {
        konferencija: req.konferencija,
        pozivi,
        greska: error.message,
        uspjeh: false,
      });
    }
  },
);

// Prikaz stranice za odgovor na poziv
router.get("/pozivi/odgovor/:token", async (req, res) => {
  try {
    const poziv = await invitationService.dohvatiPoziv(req.params.token);

    if (!poziv) {
      return res.status(400).render("odgovor-poziva", {
        poziv: null,
        greska: "Poziv je istekao ili je već obrađen.",
        currentUser: req.user || null,
        token: req.params.token,
      });
    }

    res.render("odgovor-poziva", {
      poziv,
      greska: null,
      currentUser: req.user || null,
      token: req.params.token,
    });
  } catch (error) {
    console.error("Greška pri dohvaćanju poziva:", error);

    res.status(500).send("Došlo je do greške pri obradi poziva.");
  }
});

// Prihvaćanje ili odbijanje poziva
router.post("/pozivi/odgovor/:token", requireAuth, async (req, res) => {
  try {
    const odgovor = req.body.odgovor;

    if (!["prihvati", "odbij"].includes(odgovor)) {
      return res.status(400).send("Neispravan odgovor na poziv.");
    }

    const status = await invitationService.odgovoriNaPoziv(
      req.params.token,
      req.user.user_id,
      odgovor === "prihvati",
    );

    res.render("rezultat-poziva", {
      status,
      greska: null,
    });
  } catch (error) {
    console.error("Greška pri odgovoru na poziv:", error);

    res.status(400).render("rezultat-poziva", {
      status: null,
      greska: error.message,
    });
  }
});

module.exports = router;
