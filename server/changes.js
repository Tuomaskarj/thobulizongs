// Julkaisua odottavat muutokset. Selain säilyttää niitä, joten ne tarkistetaan
// uudelleen joka pyynnöllä.
import { KOKOELMAT, UUSI_KUVA, kokoelma, polku, parse, tarkista, kirjoita, uusiTunniste } from './content.js';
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
  await Promise.all(jobs);
  return kohteet;
}

export function sallitutKuvat(snap, liitteet) {
  const kuvat = new Set([...snap.files.keys()].filter((p) => p.startsWith('kuvat/')).map((p) => `/${p}`));
  for (const nimi of liitteet) if (UUSI_KUVA.test(nimi)) kuvat.add(`/kuvat/${nimi}`);
  return kuvat;
}

// Yksi muutos: { toiminto: 'tallenna'|'poista', kokoelma, id?, kentat?, body? }
// kentat kuvaa kohteen koko uuden tilan: puuttuva kenttä poistetaan.
export function valmistele(muutos, sisalto, snap, kuvat) {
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
