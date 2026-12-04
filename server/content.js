// Sisällön säännöt. Tämä on ainoa paikka, joka päättää mitä takaovi saa
// kirjoittaa. Tekoäly ei koskaan anna tiedostopolkuja: se valitsee kokoelman
// ja kohteen, ja polku muodostetaan täällä.
import { HttpError } from './http.js';

export const KOKOELMAT = {
  keikat: {
    nimi: 'Keikat', kansio: '_keikat', pvmTunnisteessa: true, otsikko: 'title',
    kentat: {
      title: { nimi: 'Tapahtuman nimi', pakollinen: true },
      date: { nimi: 'Päivämäärä', tyyppi: 'pvm', pakollinen: true },
      time: { nimi: 'Kellonaika', tyyppi: 'kello' },
      venue: { nimi: 'Paikka', pakollinen: true },
      city: { nimi: 'Kaupunki', pakollinen: true },
      type: { nimi: 'Tyyppi', valinnat: ['Avoin', 'Häät', 'Juhlat', 'Yksityinen', 'Yritystapahtuma'], pakollinen: true },
      info: { nimi: 'Lisätietoja' },
    },
  },
  uutiset: {
    nimi: 'Uutiset', kansio: '_uutiset', pvmTunnisteessa: true, otsikko: 'title', leipateksti: true,
    kentat: {
      title: { nimi: 'Otsikko', pakollinen: true },
      date: { nimi: 'Päivämäärä', tyyppi: 'pvm', pakollinen: true },
      excerpt: { nimi: 'Lyhyt kuvaus' },
      image: { nimi: 'Kansikuva', tyyppi: 'kuva' },
    },
  },
  settilista: {
    nimi: 'Settilista', kansio: '_settilista', otsikko: 'title',
    kentat: {
      title: { nimi: 'Kappaleen nimi', pakollinen: true },
      artist: { nimi: 'Esittäjä', pakollinen: true },
      year: { nimi: 'Vuosi', tyyppi: 'vuosi' },
      genre: { nimi: 'Tyylilaji', valinnat: ['Suomalainen iskelmä', 'Rock & Pop', 'Tanssi & Viihde', 'Kansainväliset'], pakollinen: true },
      featured: { nimi: 'Näytä etusivulla', tyyppi: 'totuus' },
    },
  },
  videot: {
    nimi: 'Videot', kansio: '_videot', otsikko: 'title',
    kentat: {
      title: { nimi: 'Otsikko', pakollinen: true },
      description: { nimi: 'Kuvaus' },
      youtube_url: { nimi: 'YouTube-osoite', tyyppi: 'youtube', pakollinen: true },
      order: { nimi: 'Järjestys', tyyppi: 'numero' },
    },
  },
  palautteet: {
    nimi: 'Meistä kerrottua', kansio: '_palautteet', otsikko: 'nimi',
    kentat: {
      nimi: { nimi: 'Asiakkaan nimi', pakollinen: true },
      tilaisuus: { nimi: 'Tilaisuus' },
      palaute: { nimi: 'Palaute', pakollinen: true },
      julkinen: { nimi: 'Julkinen', tyyppi: 'totuus' },
    },
  },
  sivut: {
    nimi: 'Etusivu', kansio: '_sisalto', otsikko: 'title', leipateksti: true, kiinteat: ['etusivu'],
    kentat: {
      title: { nimi: 'Otsikko', pakollinen: true },
      bandi_kuva: { nimi: 'Bändikuva', tyyppi: 'kuva' },
      keikka_kuva: { nimi: 'Keikkakuva', tyyppi: 'kuva' },
    },
  },
};

// Kuvat, joiden tiedosto korvataan samalla nimellä (bandi.html käyttää näitä).
export const KUVAKOHTEET = {
  asko: 'Asko Ristimäki', viivi: 'Viivi', mustis: 'Mustis', jarmo: 'Jarmo Haukilahti',
  timo: 'Timo Ristimäki', mika: 'Mika', bandi: 'Bändin yhteiskuva (Bändi-sivu)',
};

// Sivujen tekstit: elementit, joilla on data-teksti="avain", ovat muokattavia.
// HTML:n teksti on oletus; korvaukset tallennetaan tiedostoon TEKSTIT_POLKU.
export const TEKSTISIVUT = ['index.html', 'bandi.html', 'keikat.html', 'setlista.html', 'uutiset.html', 'footer.js'];
export const TEKSTIT_POLKU = '_tekstit/tekstit.md';
export const SIVUNIMET = { etusivu: 'Etusivu', bandi: 'Bändi-sivu', keikat: 'Keikat-sivu', setlista: 'Settilista-sivu', uutiset: 'Uutiset-sivu', yleinen: 'Sivun alareuna' };

export const UUSI_KUVA = /^kuva-[a-z0-9-]{6,40}\.jpg$/;
const TUNNISTE = /^[^/\\\0]{1,200}$/;

export function kokoelma(avain) {
  if (typeof avain !== 'string' || !Object.hasOwn(KOKOELMAT, avain)) throw new HttpError(400, 'Tuntematon sisältötyyppi.');
  return KOKOELMAT[avain];
}

export function polku(avain, tunniste) {
  if (typeof tunniste !== 'string' || !TUNNISTE.test(tunniste) || tunniste.startsWith('.')) {
    throw new HttpError(400, 'Virheellinen tunniste.');
  }
  return `${kokoelma(avain).kansio}/${tunniste}.md`;
}

// Sama tulkinta kuin scripts/build.py:ssä.
export function parse(text) {
  text = text.replace(/\r\n/g, '\n').replace(/^\uFEFF/, '');
  const match = text.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*\n?/);
  const block = match ? match[1] : text;
  const body = match ? text.slice(match[0].length) : '';
  const kentat = {};
  let current = null;
  for (const line of block.split('\n')) {
    if (!line.trim()) continue;
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_-]*)[ \t]*:(.*)$/);
    if (m) {
      current = m[1];
      let v = m[2].trim();
      if (v.length >= 2 && v[0] === v.at(-1) && `"'`.includes(v[0])) v = v.slice(1, -1);
      kentat[current] = v.trim();
    } else if (current && /^[ \t]/.test(line)) {
      kentat[current] = `${kentat[current]} ${line.trim()}`.trim();
    }
  }
  // Monirivisen arvon merkintä (>-, |) ei kuulu itse arvoon.
  for (const k of Object.keys(kentat)) kentat[k] = kentat[k].replace(/^[>|][+-]?\s+/, '');
  return { kentat, body: body.trim() };
}

// Sivut upottavat sisällön HTML:ään, joten kulmasulkeita ei sallita ja suorat
// lainausmerkit vaihdetaan suomalaisiin.
function siisti(value) {
  if (/[<>]/.test(value)) throw new HttpError(400, 'Merkkejä < ja > ei voi käyttää.');
  return value.replace(/[\u0000-\u0008\u000B-\u001F\u007F\u2028\u2029]/g, '').replace(/\\/g, '/').replace(/"/g, '”');
}

function arvo(maarittely, raw, kuvat) {
  const { nimi, tyyppi, valinnat } = maarittely;
  const v = siisti(String(raw).replace(/\s+/g, ' ')).trim();
  if (v === '') return '';
  const virhe = (ohje) => new HttpError(400, `${nimi}: ${ohje}`);
  if (v.length > 600) throw virhe('liian pitkä teksti.');
  if (valinnat && !valinnat.includes(v)) throw virhe(`sallitut arvot ovat ${valinnat.join(', ')}.`);
  if (tyyppi === 'pvm') {
    const d = v.slice(0, 10);
    const date = new Date(`${d}T12:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}(T[0-9:.+Z-]+)?$/.test(v) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== d) {
      throw virhe('anna muodossa vvvv-kk-pp.');
    }
  }
  if (tyyppi === 'kello' && !/^([01]?\d|2[0-3])[:.][0-5]\d$/.test(v)) throw virhe('anna muodossa tt:mm.');
  if (tyyppi === 'vuosi' && !/^\d{4}$/.test(v)) throw virhe('anna nelinumeroinen vuosi.');
  if (tyyppi === 'numero' && !/^\d{1,4}$/.test(v)) throw virhe('anna kokonaisluku.');
  if (tyyppi === 'totuus' && !['true', 'false'].includes(v)) throw virhe('arvon pitää olla true tai false.');
  if (tyyppi === 'youtube' && !/^https:\/\/(www\.|m\.)?(youtube\.com\/|youtu\.be\/)[\w\-?=&%./]+$/.test(v)) {
    throw virhe('anna YouTube-videon https-osoite.');
  }
  if (tyyppi === 'kuva' && !kuvat.has(v)) throw virhe('kuvaa ei löydy. Liitä kuva ensin.');
  if (tyyppi === 'kuva') return v.replace(/^(\/kuvat\/kuva-[a-z0-9-]{6,40})\.jpg$/, '$1.webp');
  return v;
}

// Palauttaa tarkistetut kentät. Vanhat kentät, joita ei muuteta, säilyvät.
export function tarkista(avain, uudet, body, vanha, kuvat) {
  const k = kokoelma(avain);
  if (!uudet || typeof uudet !== 'object' || Array.isArray(uudet)) throw new HttpError(400, 'Kentät puuttuvat.');
  const kentat = { ...(vanha?.kentat || {}) };
  for (const [key, raw] of Object.entries(uudet)) {
    if (!Object.hasOwn(k.kentat, key)) throw new HttpError(400, `Tuntematon kenttä: ${key}`);
    if (vanha && String(raw) === vanha.kentat[key]) continue; // ennallaan
    const v = raw === null ? '' : arvo(k.kentat[key], raw, kuvat);
    if (v === '') delete kentat[key];
    else kentat[key] = v;
  }
  for (const [key, m] of Object.entries(k.kentat)) {
    if (m.pakollinen && !kentat[key]) throw new HttpError(400, `${m.nimi} puuttuu.`);
  }
  let teksti = vanha?.body || '';
  if (typeof body === 'string' && body.trim() !== teksti) {
    if (!k.leipateksti) {
      if (body.trim()) throw new HttpError(400, 'Tässä sisältötyypissä ei ole leipätekstiä.');
    } else {
      if (body.length > 10000) throw new HttpError(400, 'Teksti on liian pitkä.');
      teksti = siisti(body.replace(/\r\n?/g, '\n')).trim();
      // Linkkien ja kuvien osoitteisiin ei sallita koodia.
      if (/\]\(\s*(javascript|data|vbscript)\s*:/i.test(teksti)) throw new HttpError(400, 'Teksti sisältää kielletyn osoitteen.');
    }
  }
  return { kentat, body: teksti };
}

export function kirjoita(avain, { kentat, body }) {
  const k = kokoelma(avain);
  const rivit = Object.entries(kentat).map(([key, v]) => {
    const tyyppi = k.kentat[key]?.tyyppi;
    const sellaisenaan = tyyppi === 'totuus' || tyyppi === 'numero' ||
      (/^[\p{L}\p{N}/]/u.test(v) && !/: |:$| #|["\\]/.test(v) && !/^(\d+([.:]\d+)*|true|false|null|yes|no)$/i.test(v));
    const turvallinen = String(v).replace(/\\/g, '/').replace(/"/g, '”');
    return `${key}: ${sellaisenaan ? v : `"${turvallinen}"`}`;
  });
  return `---\n${rivit.join('\n')}\n---\n${body ? `${body}\n` : ''}`;
}

export function uusiTunniste(avain, kentat, olemassa) {
  const k = kokoelma(avain);
  if (k.kiinteat) throw new HttpError(400, 'Tänne ei voi lisätä uusia sivuja.');
  const nimi = String(kentat[k.otsikko] || '').toLowerCase().normalize('NFC')
    .replace(/[^a-z0-9åäö]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'uusi';
  const alku = k.pvmTunnisteessa ? `${String(kentat.date).slice(0, 10)}-${nimi}` : nimi;
  let tunniste = alku;
  for (let i = 2; olemassa.has(polku(avain, tunniste)); i++) tunniste = `${alku}-${i}`;
  return tunniste;
}

const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
export function tekstitHtmlista(html) {
  const out = [];
  for (const m of html.matchAll(/<(\w+)\b[^>]*\sdata-teksti="([a-z0-9_]{1,60})"[^>]*>([^<]*)<\/\1>/g)) {
    out.push({ avain: m[2], oletus: m[3].replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (x) => ENT[x]).replace(/\s+/g, ' ').trim() });
  }
  return out;
}

export function tarkistaTeksti(arvo) {
  if (typeof arvo !== 'string') throw new HttpError(400, 'Teksti puuttuu.');
  const v = siisti(arvo.replace(/\s+/g, ' ')).trim();
  if (v.length > 1500) throw new HttpError(400, 'Teksti on liian pitkä.');
  return v;
}

export function kirjoitaTekstit(kentat) {
  const rivit = Object.entries(kentat).sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}: "${String(v).replace(/\\/g, '/').replace(/"/g, '”')}"`);
  return `---\n${rivit.join('\n')}\n---\n`;
}
