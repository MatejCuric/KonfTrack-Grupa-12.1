const reviewModel = require("../models/review.model");


function greska(poruka,status){
    const error = new Error(poruka);
    error.status=status;
    return error;
}

function odrediStanje(dodjela){
    if(dodjela.reviewId){
        return{ stanjeRecenzije: "predana", mozePredati: false};
    }
    if (dodjela.stanjeRada !== "u recenziji" || !dodjela.versionId){
        return { stanjeRecenzije: "nije otvorena", mozePredati:false};
    }
    if (dodjela.rok && new Date(dodjela.rok)< new Date()){
        return { stanjeRecenzije:"kasni", mozePredati:true};
    }
    return {stanjeRecenzije:"na čekanju", mozePredati:true};
}

// provjera je li recenzent upisao ispravne vrijednosti

function cijeliBroj(vrijednost){
    if (vrijednost === undefined || vrijednost===null){
        return null;
    }
    const tekst = String(vrijednost).trim();
    if (tekst===""){
        return null;
    }

    const broj=Number(tekst);

    if (!Number.isInteger(broj)){
        return null;
    }
    return broj;
}

function validacijaRecenzije(ulaz){
    const greske ={};

    const ocjena = cijeliBroj(ulaz.ocjena);
    if(ocjena===null || ocjena<-3 || ocjena>3){
        greske.ocjena = "Ocjena mora biti cijeli broj od -3 do 3";
    }

    const strucnost =cijeliBroj(ulaz.strucnost);
    if (strucnost===null || strucnost<1 || strucnost>5){
        greske.strucnost="Stručnost mora biti cijeli broj od 1 do 5";
    }

    const komentarAutorima = (ulaz.komentarAutorima || "").trim();
    if (!komentarAutorima){
        greske.komentarAutorima="Komentar autorima je obavezan";
    }else if (komentarAutorima.length>5000){
        greske.komentarAutorima="Komentar autorima može sadržavati najviše 5000 znakova";
    }

    const povjerljivKomentar = (ulaz.povjerljivKomentar || "").trim();
    if(povjerljivKomentar.length>5000){
        greske.povjerljivKomentar="Povjerljiv komentar može sadržavati najviše 5000 znakova";
    }

    return {
        greske,
        podaci:{
            ocjena,
            strucnost,
            komentarAutorima,
            povjerljivKomentar: povjerljivKomentar||null
        }
    };
}

async function getAssignedReviews(reviewerId){
    const dodjele = await reviewModel.dohvatiDodjeleRecenzenta(reviewerId);
    for (const dodjela of dodjele){
        const stanje = odrediStanje(dodjela);
        dodjela.stanjeRecenzije=stanje.stanjeRecenzije
        dodjela.mozePredati=stanje.mozePredati;

    }
    return dodjele;
}

async function getReviewById(id, reviewerId) {
    const assignmentId = cijeliBroj(id);
    if(assignmentId){
        const dodjela = await reviewModel.dohvatiDodjeluRecenzenta(assignmentId,reviewerId);
    }else{
        const dodjela=null;
    }
    if(!dodjela){
        throw greska("Tražena recenzija ne postoji.", 404);
    }

    const stanje=odrediStanje(dodjela);
    dodjela.stanjeRecenzije=stanje.stanjeRecenzije;
    dodjela.mozePredati=stanje.mozePredati;

    return dodjela;
}

async function submitReview(id,data,reviewerId){
    const dodjela = await getReviewById(id, reviewerId);

    if (!dodjela.mozePredati){
        throw greska("Recenziju nije moguće predati jer je već predana ili rad nije u recenziji.",409);
    }

    const {greske, podaci} =validacijaRecenzije(data);
    if(Object.keys(greske).length>0){
        return {greske,podaci};
    }

    const spremljena = await reviewModel.spremiRecenziju(dodjela.assignmentId,dodjela.versionId,podaci);
    if (!spremljena){
        throw greska("Recenzija je već predana.", 409);
    }
    return{greske:{}};
}

module.exports={
    getAssignedReviews,
    getReviewById,
    submitReview
};