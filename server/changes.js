// Julkaisua odottavat muutokset. Selain säilyttää niitä, joten ne tarkistetaan
// uudelleen joka pyynnöllä.
import { KOKOELMAT, KUVAKOHTEET, SIVUNIMET, TEKSTISIVUT, TEKSTIT_POLKU, UUSI_KUVA, tekstitHtmlista, tarkistaTeksti, kokoelma, polku, parse, tarkista, kirjoita, uusiTunniste } from './content.js';
import { readFile } from './github.js';
import { HttpError } from './http.js';

export async function lataaSisalto(snap) {
  const kohteet = new Map(); // polku → { kokoelma, id, sha, kentat, body }
  const jobs = [];
  for (const [avain, k] of Object.entries(KOKOELMAT)) {
    for (const [path, sha] of snap.files) {
      const [kansio, tiedosto, ...muut] = path.split('/');
      if (kansio !== k.kansio || muut.length || !tiedosto?.endsWith('.md')) continue;
      jobs.push(readFile(sha).then((t) => kohteet.set(path, { kokoelma: avain, id: tiedosto.slice(0, -3), sha, ...parse(t) })));
    }
  }
  const tekstit = new Map();
  let nykyiset = {};
  for (const p of TEKSTISIVUT) {
    const sha = snap.files.get(p);
    if (sha) jobs.push(readFile(sha).then((t) => { for (const x of tekstitHtmlista(t)) tekstit.set(x.avain, x); }));
  }
  const osha = snap.files.get(TEKSTIT_POLKU);
  if (osha) jobs.push(readFile(osha).then((t) => { nykyiset = parse(t).kentat; }));
  await Promise.all(jobs);
  for (const t of tekstit.values()) t.nykyinen = nykyiset[t.avain] ?? '';
  kohteet.tekstit = tekstit;
  kohteet.tekstitNykyiset = Object.fromEntries(Object.entries(nykyiset).filter(([k]) => tekstit.has(k)));
  return kohteet;
}

export function sallitutKuvat(snap, liitteet) {
  const kuvat = new Set([...snap.files.keys()].filter((p) => p.startsWith('kuvat/')).map((p) => `/${p}`));
  for (const nimi of liitteet) if (UUSI_KUVA.test(nimi)) { kuvat.add(`/kuvat/${nimi}`); kuvat.add(`/kuvat/${nimi.replace(/\.jpg$/, '.webp')}`); }
  return kuvat;
}

// Yksi muutos: { toiminto: 'tallenna'|'poista', kokoelma, id?, kentat?, body? }
// kentat kuvaa kohteen koko uuden tilan: puuttuva kenttä poistetaan.
export function valmistele(muutos, sisalto, snap, kuvat) {
  if (muutos?.toiminto === 'teksti') {
    const t = typeof muutos.avain === 'string' ? sisalto.tekstit?.get(muutos.avain) : undefined;
    if (!t) throw new HttpError(400, 'Tuntematon teksti. Valitse teksti listasta.');
    return { toiminto: 'teksti', kokoelma: 'tekstit', id: t.avain, avain: t.avain, arvo: tarkistaTeksti(muutos.arvo ?? ''), uusi: false, kentat: {}, body: '' };
  }
  if (muutos?.toiminto === 'kumoa') {
    if (typeof muutos.commit !== 'string' || !/^[0-9a-f]{40}$/.test(muutos.commit)) throw new HttpError(400, 'Tuntematon julkaisu.');
    const kuvaus = (Array.isArray(muutos.kuvaus) ? muutos.kuvaus : []).slice(0, 8).map((x) => String(x).replace(/[<>]/g, '').slice(0, 120));
    return { toiminto: 'kumoa', kokoelma: 'kumoa', id: muutos.commit.slice(0, 7), commit: muutos.commit, kuvaus, uusi: false, kentat: {}, body: '' };
  }
  if (muutos?.toiminto === 'kuvapoisto') {
    const { kohde } = muutos;
    if (typeof kohde !== 'string' || !Object.hasOwn(KUVAKOHTEET, kohde)) throw new HttpError(400, 'Tuntematon kuvan paikka.');
    if (!snap.files.has(`kuvat/${kohde}.webp`)) throw new HttpError(400, 'Tässä paikassa ei ole kuvaa; sivulla näkyy jo paikkamerkki.');
    return { toiminto: 'kuvapoisto', kokoelma: 'jasenkuvat', id: kohde, kohde, uusi: false, kentat: {}, body: '' };
  }
  if (muutos?.toiminto === 'kuva') {
    const { kohde, kuva } = muutos;
    if (typeof kohde !== 'string' || !Object.hasOwn(KUVAKOHTEET, kohde)) throw new HttpError(400, 'Tuntematon kuvan paikka.');
    const nimi = typeof kuva === 'string' ? kuva.replace(/^\/kuvat\//, '') : '';
    if (!UUSI_KUVA.test(nimi) || !kuvat.has(`/kuvat/${nimi}`)) throw new HttpError(400, 'Kuvaa ei löydy. Liitä kuva ensin.');
    return { toiminto: 'kuva', kokoelma: 'jasenkuvat', id: kohde, kohde, kuva: nimi, uusi: false, kentat: {}, body: '' };
  }
  const { toiminto, kokoelma: avain } = muutos || {};
  const k = kokoelma(avain);
  if (toiminto !== 'tallenna' && toiminto !== 'poista') throw new HttpError(400, 'Tuntematon toiminto.');
  const uusi = muutos.uusi === true || !muutos.id;
  let id = muutos.id;
  let vanha = null;
  if (!uusi) {
    vanha = sisalto.get(polku(avain, id));
    if (!vanha) throw new HttpError(409, 'Muokattavaa kohdetta ei enää löydy.');
    if (muutos.sha && muutos.sha !== vanha.sha) {
      throw new HttpError(409, 'Kohde on muuttunut sillä välin. Hylkää muutos ja tee se uudelleen.');
    }
  }
  if (toiminto === 'poista') {
    if (uusi || k.kiinteat) throw new HttpError(400, 'Tätä ei voi poistaa.');
    return { toiminto, kokoelma: avain, id, sha: vanha.sha, uusi: false, kentat: vanha.kentat, body: vanha.body };
  }
  const uudet = { ...muutos.kentat };
  // Vain sallitut kentät; vanhan CMS:n ylimääräiset säilyvät sellaisinaan.
  for (const key of Object.keys(uudet)) if (vanha && !Object.hasOwn(k.kentat, key) && uudet[key] === vanha.kentat[key]) delete uudet[key];
  for (const key of Object.keys(k.kentat)) if (vanha && key in vanha.kentat && !(key in uudet)) uudet[key] = '';
  const tulos = tarkista(avain, uudet, muutos.body, vanha, kuvat);
  if (uusi) {
    // Uuden kohteen tunniste muodostetaan aina palvelimella.
    id = uusiTunniste(avain, tulos.kentat, snap.files);
  }
  return { toiminto, kokoelma: avain, id, sha: vanha?.sha, uusi, ...tulos };
}

export function tiedosto(m) {
  const path = polku(m.kokoelma, m.id);
  return m.toiminto === 'poista' ? { path, delete: true } : { path, content: kirjoita(m.kokoelma, m) };
}

// Näytettävä kuvaus: mitkä kentät muuttuvat.
export function esikatselu(m, sisalto) {
  if (m.toiminto === 'kumoa') {
    return { otsikko: 'Kumotaan aiempi julkaisu', rivit: (m.kuvaus.length ? m.kuvaus : ['(ei kuvausta)']).map((r) => ({ nimi: 'Palautetaan', ennen: '', jalkeen: r })) };
  }
  if (m.toiminto === 'kuvapoisto') {
    return { otsikko: `Poistetaan kuva: ${KUVAKOHTEET[m.kohde]}`, rivit: [{ nimi: 'Kuva', ennen: `/kuvat/${m.kohde}.webp`, jalkeen: 'Poistetaan, sivulle jää paikkamerkki' }] };
  }
  if (m.toiminto === 'teksti') {
    const t = sisalto.tekstit.get(m.avain);
    const sivu = SIVUNIMET[m.avain.split('_')[0]] || 'Sivu';
    return { otsikko: `Muutetaan teksti: ${sivu}`, rivit: [{ nimi: 'Teksti', ennen: t.nykyinen || t.oletus, jalkeen: m.arvo || t.oletus }] };
  }
  if (m.toiminto === 'kuva') {
    return { otsikko: `Vaihdetaan kuva: ${KUVAKOHTEET[m.kohde]}`, rivit: [{ nimi: 'Uusi kuva', ennen: '', jalkeen: `/kuvat/${m.kuva}` }] };
  }
  const k = KOKOELMAT[m.kokoelma];
  const vanha = m.uusi ? null : sisalto.get(polku(m.kokoelma, m.id));
  const rivit = [];
  for (const key of new Set([...Object.keys(vanha?.kentat || {}), ...Object.keys(m.kentat)])) {
    const ennen = vanha?.kentat[key] ?? '';
    const jalkeen = m.toiminto === 'poista' ? '' : (m.kentat[key] ?? '');
    if (m.uusi || m.toiminto === 'poista' || ennen !== jalkeen) rivit.push({ nimi: k.kentat[key]?.nimi || key, ennen, jalkeen });
  }
  if (k.leipateksti && (m.uusi || m.toiminto === 'poista' || (vanha?.body || '') !== m.body)) {
    rivit.push({ nimi: 'Teksti', ennen: vanha?.body || '', jalkeen: m.toiminto === 'poista' ? '' : m.body });
  }
  const tyyppi = m.toiminto === 'poista' ? 'Poistetaan' : m.uusi ? 'Uusi' : 'Muutetaan';
  return { otsikko: `${tyyppi}: ${k.nimi} – ${m.kentat[k.otsikko] || m.id}`, rivit };
}
