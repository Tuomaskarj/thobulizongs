// Tekstien korvaus: data-teksti-elementit saavat arvon data.json-tiedoston
// tekstit-osiosta. HTML:ssä oleva teksti on oletus, jos korvausta ei ole.
(function () {
  function korvaa(tekstit) {
    document.querySelectorAll('[data-teksti]').forEach(function (el) {
      var arvo = tekstit[el.getAttribute('data-teksti')];
      if (typeof arvo === 'string' && arvo !== '') el.textContent = arvo;
    });
  }
  function aja() {
    fetch('/data.json?v=' + Date.now())
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (d) { if (d && d.tekstit) korvaa(d.tekstit); })
      .catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', aja);
  else aja();
})();
