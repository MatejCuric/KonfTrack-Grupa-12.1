
const express = require("express");
const router = express.Router();
 
const multer = require("multer");
 
const paperService = require("../services/paper.service");
const conferenceService = require("../services/conference.service");
const storageService = require("../services/storage.service"); // NOVO
 
const { requireAuth } = require("../middleware/auth.middleware");
 
// Omogućujemo backendu primanje PDF datoteke koju šalje EJS obrazac
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});
 
router.get("/moji-radovi", requireAuth, async (req, res) => {
  try {
    const radovi = await paperService.dohvatiRadoveKorisnika(req.user.user_id);
 
    res.render("moji-radovi", {
      radovi,
      currentUser: req.user,
    });
  } catch (err) {
    console.error("Greška pri dohvaćanju radova:", err);
    res.status(500).send("Greška pri dohvaćanju radova.");
  }
});
 
// Prikaz obrasca za predaju rada
router.get("/predaj-rad", requireAuth, async (req, res) => {
  try {
    // Dohvaća ID konferencije iz URL-a
    const konferencijaId = req.query.konferencija;
 
    // Ako ID nije naveden, korisnik mora odabrati konferenciju tako da na njezinoj stranici klikne "Predaj rad"
    if (!konferencijaId) {
      return res.status(400).render("predaj-rad", {
        konferencija: null,
        konferencije: [],
        korisnici: [],
        vrijednosti: {},
        greske: {},
        poruka:
          "Za predaju rada potrebno je najprije odabrati konferenciju na početnoj stranici za koju je otvorena prijava radova.",
      });
    }
 
    // Dohvaća konferencije kod kojih je prijava još otvorena
    const otvoreneKonferencije =
      await conferenceService.dohvatiOtvoreneKonferencije();
 
    // Pronalazi traženu konferenciju
    const konferencija = otvoreneKonferencije.find(
      (konf) => konf.id === Number(konferencijaId),
    );
 
    // Ako konferencija ne postoji ili prijava nije otvorena, korisniku se ne prikazuje obrazac za predaju
    if (!konferencija) {
      return res.status(404).render("predaj-rad", {
        konferencija: null,
        konferencije: [],
        korisnici: [],
        vrijednosti: {},
        greske: {},
        poruka:
          "Odabrana konferencija ne postoji ili trenutačno nije otvorena za prijavu radova.",
      });
    }
 
    // Početne vrijednosti obrasca
    const vrijednosti = {
      konferencijaId: konferencija.id,
      naslov: "",
      tema: "",
      sazetak: "",
      kljucneRijeci: "",
      koautori: [],
      pozvani: [
        {
          ime: "",
          email: "",
        },
      ],
      kontaktIme: "",
      kontaktEmail: "",
    };
 
    // Privremeno prazno polje dok ne povežemo bazu podataka
    const korisnici = [];
 
    // Početno nema pogrešaka validacije
    const greske = {};
 
    // Početno nema dodatne poruke
    const poruka = null;
 
    // Prikazuje obrazac za točno određenu konferenciju
    res.render("predaj-rad", {
      konferencija,
      konferencije: [konferencija],
      korisnici,
      vrijednosti,
      greske,
      poruka,
    });
  } catch (error) {
    console.error("Greška pri prikazu obrasca za predaju rada:", error);
 
    res.status(500).send("Došlo je do greške na poslužitelju.");
  }
});
 
// Prikaz obrasca za uređivanje nacrta
router.get("/uredi-rad/:id", requireAuth, async (req, res) => {
  try {
    const rad = await paperService.dohvatiRadZaUredivanje(
      Number(req.params.id),
      req.user.user_id,
    );
 
    // Rad ne postoji ili korisnik nije njegov autor
    if (!rad) {
      return res.status(404).send("Rad nije pronađen.");
    }
 
    // Uređivati se može samo nacrt
    if (rad.stanje !== "nacrt") {
      req.session.poruka = "Predani rad više nije moguće uređivati.";
      return res.redirect("/moji-radovi");
    }
 
    const konferencija = await conferenceService.dohvatiKonferencijuPoId(
      rad.conference_id,
    );
 
    // Vrijednosti obrasca popunjene podacima iz nacrta
    const vrijednosti = {
      paperId: rad.paper_id,
      konferencijaId: rad.conference_id,
      naslov: rad.naslov || "",
      tema: rad.topic_id,
      sazetak: rad.sazetak || "",
      kljucneRijeci: rad.kljucneRijeci || "",
      koautori: [],
      pozvani: [{ ime: "", email: "" }],
      kontaktIme: "",
      kontaktEmail: "",
      imaPdf: !!rad.datoteka,
    };
 
    res.render("predaj-rad", {
      konferencija,
      konferencije: konferencija ? [konferencija] : [],
      korisnici: [],
      vrijednosti,
      greske: {},
      poruka: null,
    });
  } catch (error) {
    console.error("Greška pri prikazu obrasca za uređivanje:", error);
    res.status(500).send("Došlo je do greške na poslužitelju.");
  }
});
 
// Sigurno preuzimanje PDF-a (samo autor, recenzent ili predsjednik)
router.get("/radovi/:id/pdf", requireAuth, async (req, res) => {
  try {
    const pdf = await paperService.dohvatiPdfAkoSmije(
      Number(req.params.id),
      req.user.user_id,
    );
 
    // Isti odgovor za "nema" i "ne smiješ", da se ne otkrije postoji li rad
    if (!pdf) {
      return res.status(404).send("Dokument nije dostupan.");
    }
 
    const url = await storageService.getSignedUrl(pdf.datoteka, pdf.internNaziv);
    res.redirect(url);
  } catch (error) {
    console.error("Greška pri preuzimanju PDF-a:", error);
    res.status(500).send("Greška pri preuzimanju dokumenta.");
  }
});
 
// pomocna funkcija za prikaz gresaka
async function prikazGresaka(req, res, greske, dodatno = {}) { // NOVO: dodatno
  const podatci = req.body;
  const konferencija = await conferenceService.dohvatiKonferencijuPoId(
    podatci.konferencija,
  );
 
  function niz(val) {
    if (Array.isArray(val)) {
      return val;
    }
    if (val === undefined) {
      return [];
    }
    return [val];
  }
 
  const pozvanaImena = niz(podatci.pozvaniIme);
  const pozvaniEmailovi = niz(podatci.pozvaniEmail);
 
  const pozvani = [];
  const brPozvanih = Math.max(pozvanaImena.length, pozvaniEmailovi.length, 1);
 
  for (let i = 0; i < brPozvanih; i++) {
    pozvani.push({
      ime: pozvanaImena[i] || "",
      email: pozvaniEmailovi[i] || "",
    });
  }
  const vrijednosti = {
    konferencijaId: podatci.konferencija,
    naslov: podatci.naslov || "",
    sazetak: podatci.sazetak || "",
    tema: podatci.tema || "",
    kljucneRijeci: podatci.kljucneRijeci || "",
    kontaktIme: podatci.kontaktIme || "",
    kontaktEmail: podatci.kontaktEmail || "",
    koautori: niz(podatci.koautori),
    pozvani: pozvani,
    paperId: podatci.paper_id || null, 
    ...dodatno, // NOVO: npr. { imaPdf: true }
  };
 
  //prikaz prethodno unesenih vrijednosti
 
  return res.status(400).render("predaj-rad", {
    konferencija: konferencija || null,
    konferencije: konferencija ? [konferencija] : [],
    korisnici: [],
    vrijednosti,
    greske,
    poruka: konferencija ? null : "Odabrana konferencija ne postoji",
  });
}
 
// primanje pdf-a (jer dolazi do greske ako je veci od 10MB)
const primanjePdf = (req, res, next) => {
  upload.single("pdf")(req, res, (error) => {
    if (error) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return prikazGresaka(req, res, {
          pdf: "PDF datoteka ne smije biti veća od 10MB",
        });
      }
      return prikazGresaka(req, res, {
        pdf: "Došlo je do greške pri učitavanju PDF datoteke",
      });
    }
    next();
  });
};
 
// Spremanje novog rada ili uređenog nacrta, s PDF-om u Supabase Storageu
router.post("/spremi-rad", requireAuth, primanjePdf, async (req, res) => {
  let putanjaPdf = null;
 
  try {
    const podatci = req.body;
    const pdf = req.file;
    const paperId = podatci.paper_id ? Number(podatci.paper_id) : null;
 
    // Ako se uređuje nacrt, provjeri da je korisnik autor i da je rad još nacrt
    let postojeci = null;
    if (paperId) {
      postojeci = await paperService.dohvatiRadZaUredivanje(
        paperId,
        req.user.user_id,
      );
      if (!postojeci || postojeci.stanje !== "nacrt") {
        return res.status(403).send("Ovaj rad nije moguće uređivati.");
      }
    }
    const imaPdf = !!postojeci?.datoteka;
 
    if (pdf && pdf.mimetype !== "application/pdf") {
      return prikazGresaka(
        req,
        res,
        { pdf: "Datoteka mora biti u PDF formatu" },
        { imaPdf },
      );
    }
 
    if (podatci.akcija === "predaj") {
      const greske = await paperService.validacijaRada(podatci, pdf, imaPdf);
      if (Object.keys(greske).length > 0) {
        return prikazGresaka(req, res, greske, { imaPdf });
      }
    } else if (podatci.akcija !== "nacrt") {
      return res.status(400).send("Nepoznata akcija obrasca");
    }
 
    // 1. Upload novog PDF-a (ako je odabran)
    if (pdf) {
      putanjaPdf = await storageService.uploadPdf(pdf.buffer);
    }
 
    // 2. Upis u bazu: ažuriranje nacrta ili novi rad
    let rad;
    if (paperId) {
      rad = await paperService.azurirajNacrt(paperId, podatci, putanjaPdf);
 
      // 3. Novi PDF je spremljen, pa stari više ne treba
      if (putanjaPdf && postojeci.datoteka) {
        try {
          await storageService.deletePdf(postojeci.datoteka);
        } catch (e) {
          console.error("Stari PDF nije obrisan:", postojeci.datoteka, e);
        }
      }
    } else {
      rad = await paperService.spremiRad(podatci, req.user.user_id, putanjaPdf);
    }
 
    req.session.poruka =
      podatci.akcija === "nacrt"
        ? "Nacrt rada uspješno je spremljen!"
        : "Rad je uspješno predan! ID rada: " + rad.paper_id;
 
    return res.redirect("/");
  } catch (error) {
    console.error("Greška pri obradi rada:", error);
 
    // Baza nije uspjela, pa brišemo NOVI PDF (stari ostaje netaknut)
    if (putanjaPdf) {
      try {
        await storageService.deletePdf(putanjaPdf);
      } catch (e) {
        console.error("Nije obrisan PDF:", putanjaPdf, e);
      }
    }
 
    return res.status(500).send("Došlo je do greške pri obradi rada");
  }
});
 
module.exports = router;
 
