import { requireSession } from '../../server/auth.js';
import { HttpError, json, handle, checkOrigin, readJson } from '../../server/http.js';
import { snapshot, commit } from '../../server/github.js';
import { lataaSisalto, sallitutKuvat, valmistele, tiedosto } from '../../server/changes.js';
import { UUSI_KUVA } from '../../server/content.js';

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
  const kaytetyt = new Set();
  for (const m of muutokset) {
    const valmis = valmistele(m, sisalto, snap, kuvat);
    const f = tiedosto(valmis);
    if (tiedostot.has(f.path)) throw new HttpError(400, 'Samaa kohdetta muutetaan kahdesti.');
    tiedostot.set(f.path, f);
    if (valmis.uusi) snap.files.set(f.path, null); // seuraava samanniminen saa oman tunnisteen
    otsikot.push(`${valmis.toiminto === 'poista' ? 'poisto' : valmis.uusi ? 'lisäys' : 'muutos'} ${f.path}`);
    if (valmis.toiminto === 'tallenna') for (const v of Object.values(valmis.kentat)) kaytetyt.add(v);
  }
  for (const [nimi, base64] of liitteet) {
    const path = `kuvat/${nimi}`;
    if (kaytetyt.has(`/${path}`) && !snap.files.has(path)) tiedostot.set(path, { path, base64 });
  }

  const sha = await commit(snap, [...tiedostot.values()], `Sisällön päivitys takaovesta\n\n${otsikot.join('\n')}`);
  return json({ ok: true, commit: sha.slice(0, 7) });
});
