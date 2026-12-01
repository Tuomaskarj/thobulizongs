// Takaoven käyttöliittymä. Kaikki teksti lisätään textContentilla.
const $ = (id) => document.getElementById(id);
const AVAIN = 'takaovi-v1';
const TERVETULOA = 'Hei! Kerro tavallisin sanoin, mitä sivulla pitäisi muuttaa. Esimerkiksi: ”Lisää keikka 3.4. Kihniänkylään klo 21.” Kuvan voit liittää Kuva-painikkeella. Mikään ei näy sivulla ennen kuin painat Julkaise.';

let tila = { viestit: [], muutokset: [], kuvat: [] }; // kuvat: { nimi, base64, liitetty }
let kiireinen = false;

try { tila = { ...tila, ...JSON.parse(sessionStorage.getItem(AVAIN) || '{}') }; } catch { /* tyhjä alku */ }
const talleta = () => { try { sessionStorage.setItem(AVAIN, JSON.stringify(tila)); } catch { /* muisti täynnä */ } };

function el(tag, teksti, luokka) {
  const e = document.createElement(tag);
  if (teksti !== undefined) e.textContent = teksti;
  if (luokka) e.className = luokka;
  return e;
}

async function pyynto(osoite, data, method = data ? 'POST' : 'GET') {
  let res;
  try {
    res = await fetch(osoite, { method, headers: data ? { 'Content-Type': 'application/json' } : {}, body: data && JSON.stringify(data) });
  } catch {
    throw new Error('Yhteys ei toimi. Tarkista verkko ja yritä uudelleen.');
  }
  const vastaus = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && osoite !== '/api/takaovi/session') naytaKirjautuminen();
    const virhe = new Error(vastaus.virhe || (res.status === 504 ? 'Vastaus kesti liian kauan. Yritä uudelleen.' : 'Jokin meni pieleen. Yritä uudelleen.'));
    virhe.status = res.status;
    throw virhe;
  }
  return vastaus;
}

function naytaKirjautuminen(viesti = '') {
  $('chat').hidden = true;
  $('kirjautuminen').hidden = false;
  $('kirjautumisvirhe').textContent = viesti;
}

function naytaChat() {
  $('kirjautuminen').hidden = true;
  $('chat').hidden = false;
  piirra();
}

const kuvanOsoite = (polku) => {
  const uusi = tila.kuvat.find((k) => `/kuvat/${k.nimi}` === polku);
  return uusi ? `data:image/jpeg;base64,${uusi.base64}` : encodeURI(polku);
};

function arvoElementti(arvo) {
  if (arvo.startsWith('/kuvat/')) {
    const img = el('img');
    img.src = kuvanOsoite(arvo);
    img.alt = 'Valittu kuva';
    return img;
  }
  if (arvo === 'true' || arvo === 'false') return el('span', arvo === 'true' ? 'Kyllä' : 'Ei');
  if (/^\d{4}-\d{2}-\d{2}/.test(arvo)) return el('span', arvo.slice(0, 10).split('-').reverse().join('.'));
  return el('span', arvo);
}

function piirra() {
  const lista = $('viestit');
  lista.replaceChildren(el('div', TERVETULOA, 'viesti assistant'));
  for (const v of tila.viestit) lista.append(el('div', v.nakyva || v.content, `viesti ${v.virhe ? 'virhe' : v.role}`));
  if (kiireinen) lista.append(el('div', kiireinen, 'viesti assistant odottaa'));

  $('julkaisu').hidden = !tila.muutokset.length;
  $('muutosotsikko').querySelector('summary').textContent =
    `Tarkista ennen julkaisua (${tila.muutokset.length} muutos${tila.muutokset.length === 1 ? '' : 'ta'})`;
  $('muutokset').replaceChildren(...tila.muutokset.map((m) => {
    const lohko = el('div', undefined, 'muutos');
    const dl = el('dl');
    for (const r of m.esikatselu.rivit) {
      const dd = el('dd');
      if (r.ennen && r.ennen !== r.jalkeen) { const d = el('del'); d.append(arvoElementti(r.ennen)); dd.append(d); }
      dd.append(r.jalkeen ? arvoElementti(r.jalkeen) : el('span', '(poistetaan)'));
      dl.append(el('dt', r.nimi), dd);
    }
    lohko.append(el('h2', m.esikatselu.otsikko), dl);
    return lohko;
  }));

  $('liitteet').replaceChildren(...tila.kuvat.filter((k) => !k.liitetty).map((k) => {
    const kehys = el('figure');
    const img = el('img');
    img.src = `data:image/jpeg;base64,${k.base64}`;
    img.alt = 'Liitetty kuva';
    const pois = el('button', '×');
    pois.type = 'button';
    pois.setAttribute('aria-label', 'Poista kuva');
    pois.onclick = () => { tila.kuvat = tila.kuvat.filter((x) => x !== k); talleta(); piirra(); };
    kehys.append(img, pois);
    return kehys;
  }));

  for (const nappi of document.querySelectorAll('#chat button, #kuva')) nappi.disabled = Boolean(kiireinen);
  $('pikavalinnat').hidden = tila.viestit.length > 0;
  lista.scrollTop = lista.scrollHeight;
}

const lisaaVirhe = (teksti) => tila.viestit.push({ role: 'assistant', content: `Virhe: ${teksti}`, nakyva: teksti, virhe: true });

// Pienentää kuvan ja muuntaa sen JPEG-muotoon. Samalla kuvan sijaintitiedot poistuvat.
async function muunnaKuva(tiedosto) {
  const url = URL.createObjectURL(tiedosto);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let koko = 1600;
    for (const laatu of [0.85, 0.75, 0.65, 0.55]) {
      const suhde = Math.min(1, koko / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * suhde));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * suhde));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; // läpinäkyvä tausta valkoiseksi
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const base64 = canvas.toDataURL('image/jpeg', laatu).split(',')[1];
      if (base64.length < 900_000) return base64;
      koko = Math.round(koko * 0.85);
    }
    throw new Error('liian suuri');
  } finally {
    URL.revokeObjectURL(url);
  }
}

$('kuva').addEventListener('change', async (e) => {
  const tiedostot = [...e.target.files];
  e.target.value = '';
  for (const t of tiedostot) {
    if (tila.kuvat.length >= 3) {
      lisaaVirhe('Yhteen julkaisuun mahtuu kolme kuvaa. Julkaise nämä ensin ja lisää loput sen jälkeen.');
      break;
    }
    try {
      const tunnus = [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, '0')).join('');
      tila.kuvat.push({ nimi: `kuva-${new Date().toISOString().slice(0, 10)}-${tunnus}.jpg`, base64: await muunnaKuva(t), liitetty: false });
    } catch {
      lisaaVirhe('Tätä kuvaa ei voitu avata. Kokeile JPG- tai PNG-kuvaa. Puhelimella voit myös ottaa kuvasta näyttökuvan ja liittää sen.');
    }
  }
  talleta();
  piirra();
});

async function laheta(teksti) {
  const uudet = tila.kuvat.filter((k) => !k.liitetty);
  if (kiireinen || (!teksti && !uudet.length)) return;
  const nakyva = teksti || 'Liitin kuvan.';
  const liite = uudet.length ? `\n[Liitetyt kuvat: ${uudet.map((k) => `/kuvat/${k.nimi}`).join(', ')}]` : '';
  uudet.forEach((k) => { k.liitetty = true; });
  tila.viestit.push({ role: 'user', content: nakyva + liite, nakyva: nakyva + (uudet.length ? ` (${uudet.length} kuva${uudet.length > 1 ? 'a' : ''})` : '') });
  kiireinen = 'Hetki, mietin…';
  piirra();
  try {
    const vastaus = await pyynto('/api/takaovi/chat', {
      viestit: tila.viestit.map(({ role, content }) => ({ role, content })),
      muutokset: tila.muutokset.map(({ esikatselu, ...m }) => m),
      kuvat: tila.kuvat.map((k) => k.nimi),
    });
    tila.viestit.push({ role: 'assistant', content: vastaus.teksti });
    tila.muutokset = vastaus.muutokset;
    $('muutosotsikko').open = true;
  } catch (e) {
    lisaaVirhe(e.message);
    $('viesti').value = teksti;
  }
  kiireinen = false;
  talleta();
  piirra();
}

$('viestilomake').addEventListener('submit', (e) => {
  e.preventDefault();
  const teksti = $('viesti').value.trim();
  $('viesti').value = '';
  laheta(teksti);
});
$('viesti').addEventListener('keydown', (e) => {
  // Tietokoneella Enter lähettää, puhelimella rivinvaihto.
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) {
    e.preventDefault();
    $('viestilomake').requestSubmit();
  }
});
$('pikavalinnat').addEventListener('click', (e) => { if (e.target.dataset.teksti) laheta(e.target.dataset.teksti); });

$('julkaise').addEventListener('click', async () => {
  if (kiireinen) return;
  if (tila.muutokset.some((m) => m.toiminto === 'poista') && !confirm('Julkaisu poistaa sisältöä sivulta. Jatketaanko?')) return;
  kiireinen = 'Julkaistaan…';
  piirra();
  try {
    await pyynto('/api/takaovi/julkaise', {
      muutokset: tila.muutokset.map(({ esikatselu, ...m }) => m),
      kuvat: tila.kuvat.map(({ nimi, base64 }) => ({ nimi, base64 })),
    });
    const kayttamatta = tila.kuvat.filter((k) => !JSON.stringify(tila.muutokset).includes(k.nimi));
    tila.muutokset = [];
    tila.kuvat = kayttamatta;
    tila.viestit.push({ role: 'assistant', content: 'Julkaistu! Muutos näkyy sivulla yleensä muutaman minuutin kuluessa. Lataa sivu uudelleen, niin näet sen.' });
  } catch (e) {
    lisaaVirhe(`${e.message} Mitään ei julkaistu. Voit kirjoittaa minulle, niin selvitetään asia.`);
  }
  kiireinen = false;
  talleta();
  piirra();
});

$('hylkaa').addEventListener('click', () => {
  if (!confirm('Hylätäänkö julkaisemattomat muutokset?')) return;
  tila.muutokset = [];
  tila.viestit.push({ role: 'assistant', content: 'Hylkäsin muutokset. Sivulla ei muuttunut mitään.' });
  talleta();
  piirra();
});

function tyhjenna() {
  tila = { viestit: [], muutokset: [], kuvat: [] };
  talleta();
}
$('uusi').addEventListener('click', () => {
  if (tila.muutokset.length && !confirm('Julkaisemattomat muutokset häviävät. Jatketaanko?')) return;
  tyhjenna();
  piirra();
});
$('ulos').addEventListener('click', async () => {
  await pyynto('/api/takaovi/session', undefined, 'DELETE').catch(() => {});
  tyhjenna();
  naytaKirjautuminen();
});

$('kirjautumislomake').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('kirjautumisvirhe').textContent = '';
  try {
    await pyynto('/api/takaovi/session', { salasana: $('salasana').value });
    $('salasana').value = '';
    naytaChat();
  } catch (virhe) {
    $('kirjautumisvirhe').textContent = virhe.message;
  }
});

pyynto('/api/takaovi/session').then(naytaChat, (e) => naytaKirjautuminen(e.status === 401 ? '' : e.message));
