// Keikkapyyntölomake → sähköposti (Resend).
import { HttpError, json, handle, checkOrigin, readJson, limiter } from '../server/http.js';

const lahetykset = limiter(5, 60 * 60 * 1000);
const TYYPIT = ['', 'Häät', 'Syntymäpäivät', 'Pub-ilta', 'Yritystapahtuma', 'Muu tilaisuus'];

export const POST = handle(async (request) => {
  checkOrigin(request);
  const data = await readJson(request, 20_000);
  if (data['bot-field']) return json({ ok: true }); // roskapostirobotti

  const kentta = (nimi, max) => String(data[nimi] ?? '').trim().slice(0, max);
  const rivi = (nimi, max) => kentta(nimi, max).replace(/\s+/g, ' ');
  const nimi = rivi('nimi', 100);
  const puhelin = rivi('puhelin', 40);
  const sahkoposti = rivi('sahkoposti', 200);
  const tyyppi = rivi('tyyppi', 40);
  const paivamaara = rivi('paivamaara', 10);
  const lisatiedot = kentta('lisatiedot', 5000);
  if (!nimi || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(sahkoposti)) {
    throw new HttpError(400, 'Täytä nimi ja toimiva sähköpostiosoite.');
  }
  if (!TYYPIT.includes(tyyppi) || (paivamaara && !/^\d{4}-\d{2}-\d{2}$/.test(paivamaara))) {
    throw new HttpError(400, 'Tarkista lomakkeen tiedot.');
  }

  const { RESEND_API_KEY, LOMAKE_VASTAANOTTAJA, LOMAKE_LAHETTAJA } = process.env;
  if (!RESEND_API_KEY || !LOMAKE_VASTAANOTTAJA) throw new HttpError(503, 'Lomake ei ole juuri nyt käytössä.');

  const key = lahetykset.key(request);
  if (lahetykset.blocked(key)) throw new HttpError(429, 'Liian monta lähetystä. Yritä myöhemmin.');
  lahetykset.hit(key);

  const kentat = [
    ['Nimi', nimi],
    ['Puhelinnumero', puhelin],
    ['Sähköposti', sahkoposti],
    ['Tilaisuuden tyyppi', tyyppi],
    ['Toivottu päivämäärä', paivamaara.split('-').reverse().join('/')], // pp/kk/vvvv
    ['Lisätietoja', lisatiedot],
  ];
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const alku = 'Sivuston keikkapyyntölomakkeelta saapui uusi yhteydenotto. Vastaa tähän viestiin, niin vastaus menee suoraan lähettäjälle.';
  const text = `${alku}\n\n` + kentat.map(([otsikko, arvo]) => `${otsikko}:\n${arvo || '–'}`).join('\n\n') + '\n\n--\nThö Bulizongs, bulizongs.fi';
  const html =
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#222">' +
    `<p>${esc(alku)}</p>` +
    '<table cellpadding="6" cellspacing="0" style="border-collapse:collapse">' +
    kentat.map(([otsikko, arvo]) => `<tr><td style="vertical-align:top;color:#666">${esc(otsikko)}</td><td style="white-space:pre-wrap">${esc(arvo || '–')}</td></tr>`).join('') +
    '</table><p style="color:#888;font-size:13px">Thö Bulizongs · bulizongs.fi</p></div>';
  const otsikko = `Keikkapyyntö: ${nimi}${tyyppi ? ` (${tyyppi})` : ''}`.slice(0, 120);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: LOMAKE_LAHETTAJA || 'bulizongs.fi <onboarding@resend.dev>',
      to: LOMAKE_VASTAANOTTAJA.split(',').map((s) => s.trim()),
      reply_to: sahkoposti,
      subject: otsikko,
      text,
      html,
    }),
  });
  if (!res.ok) {
    console.error('Resend', res.status, await res.text());
    throw new HttpError(502, 'Lähetys epäonnistui. Yritä uudelleen.');
  }
  return json({ ok: true });
});
