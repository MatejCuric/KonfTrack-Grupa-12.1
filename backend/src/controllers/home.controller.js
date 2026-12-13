const express = require("express");
const router = express.Router();

const conferenceService = require("../services/conference.service");

// Početna stranica s dinamičkim popisom konferencija
router.get("/", async (req, res) => {
  try {
    const sveKonferencije = await conferenceService.dohvatiSveKonferencije();
    const trenutniDatum = new Date();

    // Konferencije otvorene za prijavu radova
    const otvoreneKonferencije =
      await conferenceService.dohvatiOtvoreneKonferencije();

    // Nadolazeće konferencije
    const nadolazeceKonferencije = sveKonferencije.filter(
      (conf) =>
        new Date(conf.rokPredaja) < trenutniDatum &&
        new Date(conf.pocetak) >= trenutniDatum,
    );

    res.render("home", {
      otvoreneKonferencije,
      nadolazeceKonferencije,
      currentUser: req.user || null,
      poruka: req.session.poruka || null,
    });

    delete req.session.poruka;
  } catch (error) {
    console.error("Greška pri dohvaćanju konferencija:", error);
    res.status(500).send("Došlo je do greške na poslužitelju.");
  }
});

// Prikaz detalja odabrane konferencije
router.get("/konferencije/:id", async (req, res) => {
  try {
    // Dohvaća ID konferencije iz URL-a
    const konferencija = await conferenceService.dohvatiKonferencijuPoId(
      req.params.id,
    );

    // Ako konferencija s tim ID-em ne postoji, vraća 404
    if (!konferencija) {
      return res.status(404).send("Tražena konferencija ne postoji.");
    }

    // Prosljeđuje podatke konferencije EJS prikazu
    res.render("konferencija", {
      konferencija,
    });
  } catch (error) {
    console.error("Greška pri dohvaćanju konferencije:", error);
    res.status(500).send("Došlo je do greške na poslužitelju.");
  }
});

module.exports = router;
