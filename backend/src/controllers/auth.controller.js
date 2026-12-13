const express = require("express");
const router = express.Router();

// Servisi za autentifikaciju i ORCID
const authService = require("../services/auth.service");
const orcidService = require("../services/orcid.service");

// Model korisnika za promjenu ORCID identifikatora
const userModel = require("../models/user.model");

// Pomoćna funkcija koja stvara novu sesiju za prijavljenog korisnika
function createUserSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) {
        return reject(error);
      }

      req.session.userId = userId;

      req.session.save((saveError) => {
        if (saveError) {
          return reject(saveError);
        }

        resolve();
      });
    });
  });
}

// Prikaz stranice za registraciju
router.get("/register", (req, res) => {
  if (req.user) {
    return res.redirect("/");
  }

  res.render("register", {
    error: null,
  });
});

// Obrada obrasca za registraciju
router.post("/register", async (req, res) => {
  try {
    await authService.registerUser(req.body);
    res.redirect("/login?registered=1");
  } catch (error) {
    console.error("Greška pri registraciji:", error);

    res.status(400).render("register", {
      error: error.message,
    });
  }
});

// Obrada poveznice za potvrdu e-mail adrese
router.get("/verify-email", async (req, res) => {
  try {
    const token = req.query.token;
    await authService.verifyEmail(token);
    res.redirect("/login?verified=1");
  } catch (error) {
    console.error("Greška pri potvrdi e-maila:", error.message);
    res.redirect("/login?verificationError=1");
  }
});

// Prikaz stranice za prijavu
router.get("/login", (req, res) => {
  if (req.user) {
    return res.redirect("/");
  }

  res.render("login", {
    error: null,
    registered: req.query.registered === "1",
    verified: req.query.verified === "1",
    verificationError: req.query.verificationError === "1",
    orcidError: req.query.orcidError === "1",
  });
});

// Obrada obrasca za prijavu
router.post("/login", async (req, res) => {
  try {
    const user = await authService.loginUser(req.body.email, req.body.password);
    await createUserSession(req, user.user_id);
    res.redirect("/");
  } catch (error) {
    res.status(401).render("login", {
      error: error.message,
      registered: false,
      verified: false,
      verificationError: false,
      orcidError: false,
    });
  }
});

// Pokreće ORCID prijavu
router.get("/auth/orcid", (req, res) => {
  try {
    const state = orcidService.generateState();
    req.session.orcidState = {
      value: state,
      purpose: "login",
    };

    const authorizationUrl = orcidService.createAuthorizationUrl(state);
    res.redirect(authorizationUrl);
  } catch (error) {
    console.error("Greška pri pokretanju ORCID prijave:", error.message);
    res.status(500).send("Nije moguće pokrenuti ORCID prijavu.");
  }
});

// ORCID callback - obrađuje običnu prijavu ili promjenu ORCID-a

router.get("/auth/orcid/callback", async (req, res) => {
  // Zadana svrha je obična prijava
  let purpose = "login";

  try {
    const { code, state, error } = req.query;

    // Dohvaćanje podataka o pokrenutom OAuth postupku iz sesije
    const oauthState = req.session.orcidState;

    // Provjera sigurnosne state vrijednosti
    if (
      !oauthState ||
      !state ||
      typeof state !== "string" ||
      state !== oauthState.value
    ) {
      throw new Error("ORCID sigurnosna provjera nije uspjela.");
    }

    // Dohvaćanje svrhe postupka
    purpose = oauthState.purpose || "login";

    // State se može iskoristiti samo jednom
    delete req.session.orcidState;

    // Ako je korisnik odustao od ORCID autentifikacije
    if (error) {
      if (purpose === "link") {
        return res.redirect("/profil?orcidGreska=1");
      }

      return res.redirect("/login?orcidError=1");
    }

    if (!code || typeof code !== "string") {
      throw new Error("ORCID nije vratio autorizacijski kod.");
    }

    // Razmjena autorizacijskog koda za ORCID token
    const tokenData = await orcidService.exchangeCodeForToken(code);

    const orcid = tokenData.orcid;

    if (!orcid || typeof orcid !== "string") {
      throw new Error("ORCID nije vratio ORCID ID.");
    }

    // SLUČAJ 1: KORISNIK MIJENJA ORCID NA POSTOJEĆEM PROFILU
    if (purpose === "link") {
      // Korisnik mora i dalje biti prijavljen
      if (!req.user) {
        return res.redirect("/login?orcidError=1");
      }

      // Provjera odgovara li korisnik iz sesije korisniku koji je pokrenuo postupak promjene ORCID-a
      if (req.user.user_id !== oauthState.userId) {
        return res.redirect("/profil?orcidGreska=1");
      }

      // Provjera osnovnog formata ORCID identifikatora
      const orcidFormat = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/i;

      if (!orcidFormat.test(orcid)) {
        throw new Error("ORCID identifikator nije ispravnog formata.");
      }

      // Ažurira se ORCID postojećeg korisnika, ID korisnika uzima se iz postojeće sesije
      await userModel.updateUser(req.user.user_id, { orcid });

      // Ne stvara novog korisnika i ne mijenja sesiju
      return res.redirect("/profil?orcidPromijenjen=1");
    }

    // SLUČAJ 2: OBIČNA PRIJAVA PUTEM ORCID-a

    // Provjera postoji li već korisnik s tim ORCID-om
    let user = await authService.findOrcidUser(orcid);

    if (user) {
      if (!user.aktivan) {
        return res.redirect("/login?orcidError=1");
      }

      await createUserSession(req, user.user_id);
      return res.redirect("/");
    }

    let ime = null;
    let prezime = null;

    if (tokenData.name) {
      const nameParts = tokenData.name.trim().split(/\s+/);

      if (nameParts.length > 0) {
        ime = nameParts[0];
        prezime = nameParts.slice(1).join(" ") || null;
      }
    }

    // Pokušaj dohvaćanja javnog ORCID profila
    try {
      const profile = await orcidService.getPublicProfile(
        orcid,
        tokenData.access_token,
      );

      ime = profile.ime || ime;
      prezime = profile.prezime || prezime;
    } catch (profileError) {
      console.log("Javni ORCID profil nije dostupan.");
    }

    // Privremeno spremanje podataka za dovršetak registracije
    req.session.pendingOrcidRegistration = {
      orcid,
      ime,
      prezime,
    };

    // Ako ime ili prezime nisu dostupni, korisnik ih unosi ručno
    if (!ime || !prezime) {
      return res.redirect("/auth/orcid/complete-registration");
    }

    // Stvaranje novog korisnika dopušteno je samo u običnoj prijavi
    user = await authService.createOrcidUser(orcid, ime, prezime);

    await createUserSession(req, user.user_id);

    res.redirect("/");
  } catch (error) {
    console.error("Greška pri ORCID postupku:", error.message);

    // Greška se prikazuje na stranici s koje je postupak pokrenut
    if (purpose === "link") {
      return res.redirect("/profil?orcidGreska=1");
    }

    res.redirect("/login?orcidError=1");
  }
});

// Prikazuje obrazac za dovršetak ORCID registracije
router.get("/auth/orcid/complete-registration", (req, res) => {
  const pending = req.session.pendingOrcidRegistration;

  if (!pending) {
    return res.redirect("/login");
  }

  res.render("orcid-complete-registration", {
    ime: pending.ime || "",
    prezime: pending.prezime || "",
    error: null,
  });
});

// Dovršetak ORCID registracije
router.post("/auth/orcid/complete-registration", async (req, res) => {
  const pending = req.session.pendingOrcidRegistration;

  if (!pending) {
    return res.redirect("/login");
  }

  try {
    const ime = req.body.ime?.trim();
    const prezime = req.body.prezime?.trim();

    if (!ime || !prezime) {
      return res.status(400).render("orcid-complete-registration", {
        ime: ime || pending.ime || "",
        prezime: prezime || pending.prezime || "",
        error: "Potrebno je unijeti ime i prezime.",
      });
    }

    const user = await authService.createOrcidUser(pending.orcid, ime, prezime);

    delete req.session.pendingOrcidRegistration;

    await createUserSession(req, user.user_id);

    res.redirect("/");
  } catch (error) {
    console.error("Greška pri dovršetku ORCID registracije:", error.message);

    res.status(400).render("orcid-complete-registration", {
      ime: req.body.ime || pending.ime || "",
      prezime: req.body.prezime || pending.prezime || "",
      error: error.message,
    });
  }
});

// Odjava korisnika
router.post("/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).send("Odjava nije uspjela.");
    }

    res.clearCookie("connect.sid");
    res.redirect("/");
  });
});

module.exports = router;
