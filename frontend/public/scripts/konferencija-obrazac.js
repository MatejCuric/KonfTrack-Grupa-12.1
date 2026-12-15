// Zajednička skripta za obrazac zahtjeva i obrazac za uređivanje konferencije
(function () {
  const forma = document.getElementById('forma-konferencija');
  const lista = document.getElementById('teme-lista');
  const poruka = document.getElementById('greske-klijent');

  // Dodavanje novog reda za temu (nova tema nema topic_id)
  document.getElementById('dodaj-temu').addEventListener('click', function () {
    const prvi = lista.querySelector('.tema-red');
    const novi = prvi.cloneNode(true);
    novi.querySelectorAll('input').forEach(function (polje) { polje.value = ''; });
    lista.appendChild(novi);
    novi.querySelector('input[name="teme"]').focus();
  });

  // Uklanjanje reda; zadnji red se samo isprazni
  lista.addEventListener('click', function (e) {
    if (!e.target.classList.contains('ukloni-temu')) return;
    const redovi = lista.querySelectorAll('.tema-red');
    if (redovi.length > 1) {
      e.target.closest('.tema-red').remove();
    } else {
      redovi[0].querySelectorAll('input').forEach(function (polje) { polje.value = ''; });
    }
  });

  // Vrijednost datumskog polja u obliku "YYYY-MM-DD" (takvi se datumi mogu uspoređivati kao tekst)
  function vrijednost(id) {
    return document.getElementById(id).value;
  }

  function danasnjiDatum() {
    const danas = new Date();
    return danas.getFullYear() + '-' +
      String(danas.getMonth() + 1).padStart(2, '0') + '-' +
      String(danas.getDate()).padStart(2, '0');
  }

  // Provjera datuma, rokova i tema prije slanja
  forma.addEventListener('submit', function (e) {
    const greske = [];

    const pocetak = vrijednost('pocetak');
    const zavrsetak = vrijednost('zavrsetak');
    if (pocetak && zavrsetak && zavrsetak < pocetak) {
      greske.push('Završetak konferencije ne smije biti prije početka.');
    }

    const rokovi = [
      ['rokPredaja', 'predaje radova'],
      ['rokRecenzija', 'recenzija'],
      ['rokObavijest', 'obavijesti autorima'],
      ['rokKonacna', 'predaje konačnih verzija']
    ];

    for (let i = 1; i < rokovi.length; i++) {
      const prethodni = vrijednost(rokovi[i - 1][0]);
      const trenutni = vrijednost(rokovi[i][0]);
      if (prethodni && trenutni && trenutni <= prethodni) {
        greske.push('Rok ' + rokovi[i][1] + ' mora biti nakon roka ' + rokovi[i - 1][1] + '.');
      }
    }

    const zadnjiRok = vrijednost('rokKonacna');
    if (pocetak && zadnjiRok && zadnjiRok >= pocetak) {
      greske.push('Svi rokovi moraju biti prije početka konferencije.');
    }

    // Kod novog zahtjeva rok predaje ne smije biti u prošlosti
    if (forma.dataset.provjeriProslost === 'da') {
      const rokPredaja = vrijednost('rokPredaja');
      if (rokPredaja && rokPredaja < danasnjiDatum()) {
        greske.push('Rok predaje radova ne smije biti u prošlosti.');
      }
    }

    const imaTemu = Array.from(lista.querySelectorAll('input[name="teme"]'))
      .some(function (polje) { return polje.value.trim() !== ''; });
    if (!imaTemu) {
      greske.push('Unesite barem jednu temu konferencije.');
    }

    if (greske.length) {
      e.preventDefault();
      poruka.textContent = greske.join(' ');
      poruka.hidden = false;
      poruka.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
})();
