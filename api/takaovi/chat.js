import { requireSession } from '../../server/auth.js';
import { HttpError, json, handle, checkOrigin, readJson } from '../../server/http.js';
import { snapshot } from '../../server/github.js';
import { lataaSisalto, sallitutKuvat, valmistele, esikatselu } from '../../server/changes.js';
import { keskustele } from '../../server/agent.js';
import { UUSI_KUVA } from '../../server/content.js';

export const POST = handle(async (request) => {
  checkOrigin(request);
  requireSession(request);
  const body = await readJson(request, 200_000);
  const viestit = (Array.isArray(body.viestit) ? body.viestit : []).slice(-20)
    .filter((v) => (v?.role === 'user' || v?.role === 'assistant') && typeof v.content === 'string' && v.content.trim())
    .map((v) => ({ role: v.role, content: v.content.slice(0, 6000) }));
  while (viestit.length && viestit[0].role !== 'user') viestit.shift();
  if (viestit.at(-1)?.role !== 'user') throw new HttpError(400, 'Viesti puuttuu.');

  const token = process.env.AI_GATEWAY_API_KEY || request.headers.get('x-vercel-oidc-token') || process.env.VERCEL_OIDC_TOKEN;
  if (!token) throw new HttpError(503, 'Tekoälyyhteyttä ei ole määritetty.');

  const snap = await snapshot();
  const sisalto = await lataaSisalto(snap);
  const liitteet = (Array.isArray(body.kuvat) ? body.kuvat.slice(0, 5).map(String) : []).filter((n) => UUSI_KUVA.test(n));
  const kuvat = sallitutKuvat(snap, liitteet);

  // Vanhentuneet ehdotukset pudotetaan pois ja niistä kerrotaan.
  const odottavat = [];
  const huomiot = [];
  for (const m of (Array.isArray(body.muutokset) ? body.muutokset : []).slice(0, 30)) {
    try {
      const valmis = valmistele(m, sisalto, snap, kuvat);
      if (valmis.uusi) valmis.id = m.id || valmis.id;
      odottavat.push(valmis);
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      huomiot.push(e.message);
    }
  }

  const tulos = await keskustele({ token, viestit, odottavat, sisalto, snap, kuvat, liitteet });
  return json({
    teksti: [...huomiot, tulos.teksti].join('\n\n'),
    muutokset: tulos.muutokset.map((m) => ({ ...m, esikatselu: esikatselu(m, sisalto) })),
  });
});
