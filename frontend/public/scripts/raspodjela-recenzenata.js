// Uživo prikazuje broj odabranih recenzenata po radu i opterećenje svakog recenzenta
(function () {
  const forma = document.getElementById('forma-raspodjela');
  if (!forma) return;

  const POTREBNO = 3;

  function osvjezi() {
    // Broj odabranih po radu; ispod tri se ističe crvenom bojom
    document.querySelectorAll('.rad').forEach(function (rad) {
      const broj = rad.querySelectorAll('.odabir:checked').length;
      const oznaka = rad.querySelector('.broj-odabranih');
      oznaka.textContent = broj;
      oznaka.style.color = broj < POTREBNO ? 'red' : 'green';
      oznaka.style.fontWeight = 'bold';
    });

    // Opterećenje = postojeće dodjele + novi odabiri u obrascu
    document.querySelectorAll('.opterecenje').forEach(function (polje) {
      const id = polje.dataset.recenzent;
      const novi = forma.querySelectorAll('.odabir.nova:checked[data-recenzent="' + id + '"]').length;
      polje.textContent = Number(polje.dataset.postojece) + novi;
    });
  }

  forma.addEventListener('change', osvjezi);

  forma.addEventListener('submit', function (e) {
    if (forma.querySelectorAll('.odabir.nova:checked').length === 0) {
      e.preventDefault();
      const poruka = document.getElementById('greske-klijent');
      poruka.textContent = 'Niste odabrali nijednu novu dodjelu.';
      poruka.hidden = false;
    }
  });

  osvjezi();
})();
