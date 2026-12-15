const express = require("express");
const router = express.Router();

const profileService = require("../services/profile.service");
const orcidService = require("../services/orcid.service");

const { requireAuth } = require("../middleware/auth.middleware");

// Prikaz profila trenutno prijavljenog korisnika
router.get("/profil", requireAuth, async (req, res) => {
  try {
    // ID korisnika uzima se iz njegove sesije
    const profil = await profileService.dohvatiProfil(req.user.user_id);

    if (!profil) {
      return res.status(404).send("Korisnik ne postoji.");
    }

    // Prikaz profila i poruka o rezultatima prethodnih radnji
    res.render("profil", {
      profil,
      greska: null,
      uspjeh: req.query.spremljeno === "1",
      orcidPromijenjen: req.query.orcidPromijenjen === "1",
      orcidGreska: req.query.orcidGreska === "1",
      emailPoslan: req.query.emailPoslan === "1",
      emailPromijenjen: req.query.emailPromijenjen === "1",
      emailGreska: req.query.emailGreska || null,
      lozinkaPromijenjena: req.query.lozinkaPromijenjena === "1",
      lozinkaGreska: req.query.lozinkaGreska || null,
    });
  } catch (error) {
    console.error("Greška pri dohvaćanju profila:", error);

    res.status(500).send("Došlo je do greške pri dohvaćanju profila.");
  }
});

// Spremanje promjena profila
router.post("/profil", requireAuth, async (req, res) => {
  try {
    await profileService.azurirajProfil(req.user.user_id, req.body);

    res.redirect("/profil?spremljeno=1");
  } catch (error) {
    console.error("Greška pri ažuriranju profila:", error);

    try {
      // Ponovno dohvaćanje postojećeg profila
      const profil = await profileService.dohvatiProfil(req.user.user_id);

      const uneseneRijeci =
        typeof req.body.kljucneRijeci === "string"
          ? req.body.kljucneRijeci
          : "";

      res.status(400).render("profil", {
        profil: {
          ...profil,
          ime: typeof req.body.ime === "string" ? req.body.ime : profil.ime,
          prezime:
            typeof req.body.prezime === "string"
              ? req.body.prezime
              : profil.prezime,
          ustanova:
            typeof req.body.ustanova === "string"
              ? req.body.ustanova
              : profil.ustanova,
          kljucneRijeci: uneseneRijeci
            .split(",")
            .map((rijec) => rijec.trim())
            .filter(Boolean),
        },
        greska: error.message,
        uspjeh: false,
        orcidPromijenjen: false,
        orcidGreska: false,
        emailPoslan: false,
        emailPromijenjen: false,
        emailGreska: null,
        lozinkaPromijenjena: false,
        lozinkaGreska: null,
      });
    } catch (greskaDohvacanja) {
      console.error(
        "Greška pri ponovnom dohvaćanju profila:",
        greskaDohvacanja,
      );

      res.status(500).send("Došlo je do greške pri obradi profila.");
    }
  }
});

// Pokreće postupak promjene e-mail adrese
router.post("/profil/email", requireAuth, async (req, res) => {
  try {
    await profileService.zatraziPromjenuEmaila(
      req.user.user_id,
      req.body.email,
    );

    res.redirect("/profil?emailPoslan=1");
  } catch (error) {
    console.error("Greška pri promjeni e-mail adrese:", error);

    res.redirect(`/profil?emailGreska=${encodeURIComponent(error.message)}`);
  }
});

// Potvrđuje novu e-mail adresu putem poveznice
router.get("/profil/potvrdi-email", async (req, res) => {
  try {
    await profileService.potvrdiPromjenuEmaila(req.query.token);

    res.redirect("/profil?emailPromijenjen=1");
  } catch (error) {
    console.error("Greška pri potvrdi nove e-mail adrese:", error);

    res.redirect(`/profil?emailGreska=${encodeURIComponent(error.message)}`);
  }
});

// Promjena postojeće lozinke ili postavljanje prve lozinke
router.post("/profil/lozinka", requireAuth, async (req, res) => {
  try {
    await profileService.promijeniLozinku(req.user.user_id, req.body);

    res.redirect("/profil?lozinkaPromijenjena=1");
  } catch (error) {
    console.error("Greška pri promjeni lozinke:", error);

    res.redirect(`/profil?lozinkaGreska=${encodeURIComponent(error.message)}`);
  }
});

// Pokreće ORCID autentifikaciju radi promjene ORCID-a na profilu
router.get("/profil/orcid", requireAuth, (req, res) => {
  try {
    const state = orcidService.generateState();

    // Spremamo svrhu postupka i ID trenutno prijavljenog korisnika
    req.session.orcidState = {
      value: state,
      purpose: "link",
      userId: req.user.user_id,
    };

    const authorizationUrl = orcidService.createAuthorizationUrl(state);

    res.redirect(authorizationUrl);
  } catch (error) {
    console.error("Greška pri pokretanju promjene ORCID-a:", error.message);

    res.redirect("/profil?orcidGreska=1");
  }
});

module.exports = router;
