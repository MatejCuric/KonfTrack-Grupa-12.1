const express = require("express");
const router = express.Router();
const reviewService = require("../services/review.service");
const {requireAuth, loadCurrentUser}=require("../middleware/auth.middleware");

// popis dodijeljenih radova
router.get("/moje-recenzije", requireAuth, async(req,res)=>{
    try{
        const recenzije = await reviewService.getAssignedReviews(req.user.user_id);
        res.render("moje-recenzije", {
            recenzije,
            currentUser: req.user,
            poruka: req.session.poruka ||null
        });
        delete req.session.poruka;
    }catch(error){
        console.error("greška pri dohvaćanju recenzija:",error);
        res.status(500).send("Došlo je do greške na poslužitelju.");
    }
});

// obrazac za recenziju
router.get("/recenzija/:id", requireAuth,async (req,res)=>{
    try{
        const dodjela = await reviewService.getReviewById(req.params.id, req.user.user_id);
        res.render("recenzija",{
            dodjela,
            vrijednosti:{},
            greske:{},
            currentUser: req.user
        });
    }catch (error){
        if(error.status){
            return res.status(error.status).send(error.message);
        }
        console.error("Greška pri dohvaćanju recenzije:", error);
        res.status(500).send("Došlo je do greške na poslužitelju.");
    }
});

// predaja recenzije
router.post("/recenzija/:id", requireAuth, async (req,res)=>{
    try{
        const rez = await reviewService.submitReview(req.params.id, req.body, req.user.user_id);

        if (Object.keys(rez.greske).length>0){
            const dodjela = await reviewService.getReviewById(req.params.id, req.user.user_id);
            return res.status(400).render("recenzija",{
                dodjela,
                vrijednosti:req.body,
                greske: rez.greske,
                currentUser: req.user
            });
        }
        req.session.poruka="Recenzija je uspješno predana.";
        res.redirect("/moje-recenzije");
    }catch (error){
        if(error.status){
            return res.status(error.status).send(error.message);
        }
        console.error("Greška pri predaji recenzije:", error);
        res.status(500).send("DOšlo je do greške na poslužitelju.");
    }
});

module.exports=router;