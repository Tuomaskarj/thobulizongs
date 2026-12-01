// Yhteiset HTTP-apurit funktioille.

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

// Estää muilta sivustoilta tulevat pyynnöt.
export function checkOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return;
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || new URL(request.url).host;
  let originHost;
  try { originHost = new URL(origin).host; } catch { throw new HttpError(403, 'Pyyntö estetty.'); }
  if (originHost !== host) throw new HttpError(403, 'Pyyntö estetty.');
}

export async function readJson(request, maxBytes) {
  if (!(request.headers.get('content-type') || '').startsWith('application/json')) {
    throw new HttpError(415, 'Väärä sisältötyyppi.');
  }
  const text = await request.text();
  if (Buffer.byteLength(text) > maxBytes) throw new HttpError(413, 'Pyyntö on liian suuri.');
  let body;
  try { body = JSON.parse(text); } catch { throw new HttpError(400, 'Virheellinen pyyntö.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Virheellinen pyyntö.');
  return body;
}

export function handle(fn) {
  return async (request) => {
    try {
      return await fn(request);
    } catch (e) {
      if (e instanceof HttpError) return json({ virhe: e.message }, e.status);
      console.error(e);
      return json({ virhe: 'Jokin meni pieleen. Yritä uudelleen.' }, 500);
    }
  };
}

// Kevyt rajoitin. Muisti on funktion instanssikohtainen, joten tämä hidastaa
// väärinkäyttöä mutta ei yksin estä sitä.
export function limiter(max, windowMs) {
  const hits = new Map();
  return {
    key: (request) => (request.headers.get('x-forwarded-for') || 'tuntematon').split(',')[0].trim(),
    blocked(key) {
      const recent = (hits.get(key) || []).filter((t) => Date.now() - t < windowMs);
      hits.set(key, recent);
      return recent.length >= max;
    },
    hit(key) { hits.set(key, [...(hits.get(key) || []), Date.now()]); },
  };
}
