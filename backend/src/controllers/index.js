const express = require("express");
const router = express.Router();

// Povezivanje kontrolera prema funkcionalnostima
router.use(require("./home.controller"));
router.use(require("./auth.controller"));
router.use(require("./profile.controller"));
router.use(require("./paper.controller"));
// U user controller smjestene korisnicke rute cija funkcionalnost nije jos implementirana
router.use(require("./user.controller"));
router.use(require("./admin.controller"));

module.exports = router;
