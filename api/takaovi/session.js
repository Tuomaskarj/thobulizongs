import { passwordOk, sessionCookie, clearCookie, requireSession } from '../../server/auth.js';
import { HttpError, json, handle, checkOrigin, readJson, limiter } from '../../server/http.js';

const yritykset = limiter(5, 15 * 60 * 1000);

export const GET = handle(async (request) => {
  requireSession(request);
  return json({ ok: true });
});

export const POST = handle(async (request) => {
  checkOrigin(request);
  const { salasana } = await readJson(request, 2000);
  const key = yritykset.key(request);
  if (yritykset.blocked(key)) throw new HttpError(429, 'Liian monta yritystä. Odota 15 minuuttia.');
  if (!passwordOk(salasana)) {
    yritykset.hit(key);
    await new Promise((r) => setTimeout(r, 1000));
    throw new HttpError(401, 'Väärä salasana.');
  }
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie() });
});

export const DELETE = handle(async (request) => {
  checkOrigin(request);
  return json({ ok: true }, 200, { 'Set-Cookie': clearCookie });
});
