// Kirjautuminen: yksi salasana (ADMIN_PASSWORD) ja allekirjoitettu eväste.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { HttpError } from './http.js';

const COOKIE = '__Host-takaovi';
const MAX_AGE = 60 * 60 * 24 * 7; // viikko

function config() {
  const password = process.env.ADMIN_PASSWORD || '';
  const token = process.env.GITHUB_TOKEN || '';
  if (password.length < 12 || !token) {
    throw new HttpError(503, 'Takaovea ei ole vielä otettu käyttöön (ADMIN_PASSWORD vähintään 12 merkkiä ja GITHUB_TOKEN).');
  }
  // Salasanan vaihto mitätöi vanhat istunnot.
  const key = createHash('sha256').update(`${password}\0${token}`).digest();
  return { password, key };
}

const same = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
const sign = (value, key) => createHmac('sha256', key).update(value).digest('base64url');

export function passwordOk(candidate) {
  return typeof candidate === 'string' && same(candidate, config().password);
}

export function sessionCookie() {
  const expires = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  return `${COOKIE}=${expires}.${sign(expires, config().key)}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Strict`;
}

export const clearCookie = `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;

export function requireSession(request) {
  const { key } = config();
  const match = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d+)\\.([\\w-]+)`));
  if (!match || !same(match[2], sign(match[1], key)) || Number(match[1]) < Date.now() / 1000) {
    throw new HttpError(401, 'Kirjaudu sisään.');
  }
}
