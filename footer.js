// footer.js — Yhteinen footer kaikille sivuille
// Muuta tätä tiedostoa → muutos näkyy kaikilla sivuilla

(function() {
  const vuosi = new Date().getFullYear();

  const html = `
    <footer>
      <div class="footer-logo">Thö Bulizongs</div>
      <p class="footer-tagline" data-teksti="yleinen_alatunniste">Tanssittavaa musiikkia · Seinäjoki</p>
      <div class="footer-links">
        <a href="index.html">Etusivu</a>
        <a href="bandi.html">Bändi</a>
        <a href="keikat.html">Keikat</a>
        <a href="setlista.html">Settilista</a>
        <a href="uutiset.html">Uutiset</a>
        <a href="index.html#yhteydenotto">Yhteystiedot</a>
      </div>
      <p class="footer-copy">© ${vuosi} Thö Bulizongs</p>
    </footer>
  `;

  // Lisätään footer bodyn loppuun.
  // Ei document.write() — se ei toimi defer-skriptissä ja hidastaa sivua.
  function asenna() {
    document.body.insertAdjacentHTML('beforeend', html);
  }

  if (document.body) {
    asenna();
  } else {
    document.addEventListener('DOMContentLoaded', asenna);
  }
})();
