const express = require("express");
const router = express.Router();

// Povezivanje kontrolera prema funkcionalnostima
router.use(require("./home.controller"));
router.use(require("./auth.controller"));
router.use(require("./profile.controller"));
router.use(require("./paper.controller"));
router.use(require("./user.controller"));
router.use(require("./admin.controller"));
router.use(require("./reviewer-invitation.controller"));
router.use(require("./review.controller"));

module.exports = router;
