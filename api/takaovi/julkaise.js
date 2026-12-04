import { requireSession } from '../../server/auth.js';
import { HttpError, json, handle, checkOrigin, readJson } from '../../server/http.js';
import { snapshot, commit, kumoaSuunnitelma } from '../../server/github.js';
import { lataaSisalto, sallitutKuvat, valmistele, tiedosto } from '../../server/changes.js';
import { rajaaWebp, KUVAKOKO, kohteenKoko } from '../../server/kuva.js';
import { UUSI_KUVA, TEKSTIT_POLKU, kirjoitaTekstit } from '../../server/content.js';

const KUVA_MAX = 1_500_000;

export const POST = handle(async (request) => {
  checkOrigin(request);
  requireSession(request);
  const body = await readJson(request, 4_400_000);
  const muutokset = Array.isArray(body.muutokset) ? body.muutokset : [];
  if (!muutokset.length || muutokset.length > 30) throw new HttpError(400, 'Julkaistavaa ei ole tai sitä on liikaa kerralla.');

  const liitteet = new Map();
  for (const k of (Array.isArray(body.kuvat) ? body.kuvat : []).slice(0, 5)) {
    const data = Buffer.from(String(k?.base64 || ''), 'base64');
    if (!UUSI_KUVA.test(k?.nimi) || data.length > KUVA_MAX || data.subarray(0, 3).toString('hex') !== 'ffd8ff') {
      throw new HttpError(400, 'Kuva ei kelpaa. Kokeile toista kuvaa.');
    }
    liitteet.set(k.nimi, data.toString('base64'));
  }

  const snap = await snapshot();
  const sisalto = await lataaSisalto(snap);
  const kuvat = sallitutKuvat(snap, [...liitteet.keys()]);
  const tiedostot = new Map();
  const otsikot = [];
  const kaytetyt = new Map();
  const tekstiMuutokset = [];
  for (const m of muutokset) {
    const valmis = valmistele(m, sisalto, snap, kuvat);
    if (valmis.toiminto === 'teksti') {
      tekstiMuutokset.push(valmis);
      otsikot.push(`teksti ${valmis.avain}`);
      continue;
    }
    if (valmis.toiminto === 'kumoa') {
      const suunnitelma = await kumoaSuunnitelma(valmis.commit, snap);
      for (const f of suunnitelma.tiedostot) {
        if (tiedostot.has(f.path)) throw new HttpError(400, 'Samaa kohdetta muutetaan kahdesti.');
        tiedostot.set(f.path, f);
      }
      otsikot.push(`kumoa ${valmis.id}`);
      continue;
    }
    if (valmis.toiminto === 'kuvapoisto') {
      const path = `kuvat/${valmis.kohde}.webp`;
      if (tiedostot.has(path)) throw new HttpError(400, 'Samaa kuvaa muutetaan kahdesti.');
      tiedostot.set(path, { path, delete: true });
      otsikot.push(`kuvan poisto ${path}`);
      continue;
    }
    if (valmis.toiminto === 'kuva') {
      const data = liitteet.get(valmis.kuva);
      const path = `kuvat/${valmis.kohde}.webp`;
      if (!data) throw new HttpError(400, 'Kuvaa ei löytynyt. Liitä kuva uudelleen.');
      if (tiedostot.has(path)) throw new HttpError(400, 'Samaa kuvaa vaihdetaan kahdesti.');
      tiedostot.set(path, { path, base64: (await rajaaWebp(data, kohteenKoko(valmis.kohde))).toString('base64') });
      otsikot.push(`kuva ${path}`);
      continue;
    }
    const f = tiedosto(valmis);
    if (tiedostot.has(f.path)) throw new HttpError(400, 'Samaa kohdetta muutetaan kahdesti.');
    tiedostot.set(f.path, f);
    if (valmis.uusi) snap.files.set(f.path, null); // seuraava samanniminen saa oman tunnisteen
    otsikot.push(`${valmis.toiminto === 'poista' ? 'poisto' : valmis.uusi ? 'lisäys' : 'muutos'} ${f.path}`);
    if (valmis.toiminto === 'tallenna') for (const [key, v] of Object.entries(valmis.kentat)) kaytetyt.set(v, KUVAKOKO[key] || [1600, 900]);
  }
  if (tekstiMuutokset.length) {
    const kentat = { ...sisalto.tekstitNykyiset };
    for (const t of tekstiMuutokset) {
      if (t.arvo === '' || t.arvo === sisalto.tekstit.get(t.avain).oletus) delete kentat[t.avain];
      else kentat[t.avain] = t.arvo;
    }
    tiedostot.set(TEKSTIT_POLKU, { path: TEKSTIT_POLKU, content: kirjoitaTekstit(kentat) });
  }
  for (const [nimi, base64] of liitteet) {
    const path = `kuvat/${nimi.replace(/\.jpg$/, '.webp')}`;
    const koko = kaytetyt.get(`/${path}`);
    if (koko && !snap.files.has(path)) tiedostot.set(path, { path, base64: (await rajaaWebp(base64, koko)).toString('base64') });
  }

  const sha = await commit(snap, [...tiedostot.values()], `Sisällön päivitys takaovesta\n\n${otsikot.join('\n')}`);
  return json({ ok: true, commit: sha.slice(0, 7) });
});
