// Sisällön luku ja julkaisu GitHubiin. Yksi julkaisu = yksi commit.
import { HttpError } from './http.js';

const cache = new Map(); // blobit eivät koskaan muutu

function config() {
  const env = process.env;
  const repo = env.GITHUB_REPO ||
    (env.VERCEL_GIT_REPO_OWNER && `${env.VERCEL_GIT_REPO_OWNER}/${env.VERCEL_GIT_REPO_SLUG}`);
  const branch = env.GITHUB_BRANCH || env.VERCEL_GIT_COMMIT_REF;
  if (!env.GITHUB_TOKEN || !repo || !branch) throw new HttpError(503, 'GitHub-yhteyttä ei ole määritetty.');
  return { repo, branch, token: env.GITHUB_TOKEN };
}

export const haara = () => config().branch;

async function api(path, options = {}) {
  const { repo, token } = config();
  const res = await fetch(`https://api.github.com/repos/${repo}/${path}`, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'takaovi',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!res.ok) {
    console.error('GitHub', res.status, path, await res.text());
    if (res.status === 401 || res.status === 403) throw new HttpError(502, 'GitHub hylkäsi avaimen. Tarkista GITHUB_TOKEN ja sen oikeudet.');
    if (res.status === 422 && path.startsWith('git/refs/')) {
      throw new HttpError(409, 'Sisältö muuttui juuri samaan aikaan. Yritä julkaista uudelleen.');
    }
    throw new HttpError(502, 'Yhteys GitHubiin epäonnistui. Yritä uudelleen.');
  }
  return res.json();
}

// Tilannekuva haarasta: tiedostot (polku → blobin tunniste).
export async function snapshot() {
  const { branch } = config();
  const ref = await api(`git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`);
  const head = ref.object.sha;
  const commit = await api(`git/commits/${head}`);
  const tree = await api(`git/trees/${commit.tree.sha}?recursive=1`);
  if (tree.truncated) throw new HttpError(502, 'Sisältöä on liikaa luettavaksi.');
  const files = new Map(tree.tree.filter((e) => e.type === 'blob').map((e) => [e.path, e.sha]));
  return { head, tree: commit.tree.sha, files };
}

export async function readFile(sha) {
  if (!cache.has(sha)) {
    const blob = await api(`git/blobs/${sha}`);
    cache.set(sha, Buffer.from(blob.content, 'base64').toString('utf8'));
    if (cache.size > 1000) cache.delete(cache.keys().next().value);
  }
  return cache.get(sha);
}

export const JULKAISUVIESTI = 'Sisällön päivitys takaovesta';
const SALLITTU_POLKU = /^(_keikat|_uutiset|_settilista|_palautteet|_videot|_sisalto|_tekstit|kuvat)\/[^/]+$/;
const haaraPolku = () => config().branch.split('/').map(encodeURIComponent).join('/');
const TUNNISTE = /^[0-9a-f]{40}$/;

// Takaoven omat julkaisut uusimmasta vanhimpaan.
export async function historia(n = 10) {
  const lista = await api(`commits?sha=${encodeURIComponent(config().branch)}&per_page=60`);
  return lista.filter((c) => c.commit.message.startsWith(JULKAISUVIESTI)).slice(0, n).map((c) => ({
    sha: c.sha,
    aika: c.commit.committer?.date || c.commit.author?.date,
    rivit: c.commit.message.split('\n').slice(2).filter(Boolean).slice(0, 8),
  }));
}

// Palauttaa sivun tilaan, joka oli ennen annettua takaoven julkaisua: kumoaa sen ja kaikki sitä
// uudemmat takaoven julkaisut. Onnistuu vain, jos tiedostoja ei ole muutettu muuten.
export async function kumoaSuunnitelma(sha, snap) {
  if (!TUNNISTE.test(sha)) throw new HttpError(400, 'Tuntematon julkaisu.');
  const lista = (await api(`commits?sha=${encodeURIComponent(config().branch)}&per_page=60`)).filter((c) => c.commit.message.startsWith(JULKAISUVIESTI));
  const loppu = lista.findIndex((c) => c.sha === sha);
  if (loppu < 0 || loppu >= 15) throw new HttpError(400, 'Tätä julkaisua ei voi kumota.');
  const nykyinen = new Map(snap.files);
  const lopputulos = new Map();
  const rivit = [];
  for (const { sha: s } of lista.slice(0, loppu + 1)) { // uusimmasta vanhimpaan
    const c = await api(`commits/${s}`);
    if (c.parents?.length !== 1 || !Array.isArray(c.files) || c.files.length === 0 || c.files.length >= 100) throw new HttpError(400, 'Tätä julkaisua ei voi kumota.');
    const vanhempi = await api(`git/commits/${c.parents[0].sha}`);
    const puu = await api(`git/trees/${vanhempi.tree.sha}?recursive=1`);
    const ennen = new Map(puu.tree.filter((e) => e.type === 'blob').map((e) => [e.path, e.sha]));
    for (const f of c.files) {
      if (!SALLITTU_POLKU.test(f.filename) || !['added', 'modified', 'removed'].includes(f.status)) throw new HttpError(400, 'Tätä julkaisua ei voi kumota.');
      const jalkeen = f.status === 'removed' ? undefined : f.sha;
      if (nykyinen.get(f.filename) !== jalkeen) {
        throw new HttpError(409, 'Tätä julkaisua ei voi kumota, koska samaa sisältöä on muutettu muulla tavalla sen jälkeen.');
      }
      const vanha = ennen.get(f.filename);
      if (vanha) nykyinen.set(f.filename, vanha); else nykyinen.delete(f.filename);
      lopputulos.set(f.filename, vanha ? { path: f.filename, sha: vanha } : { path: f.filename, delete: true });
    }
    rivit.push(...c.commit.message.split('\n').slice(2).filter(Boolean).slice(0, 8));
  }
  // Tiedosto, joka palaa täsmälleen nykyiseen tilaansa, jätetään pois.
  const tiedostot = [...lopputulos.values()].filter((f) => (f.delete ? snap.files.has(f.path) : snap.files.get(f.path) !== f.sha));
  return { tiedostot, rivit: rivit.slice(0, 12) };
}

// files: [{ path, content }] teksti, [{ path, base64 }] kuva, [{ path, delete: true }]
export async function commit(snap, files, message) {
  const entries = [];
  for (const f of files) {
    const entry = { path: f.path, mode: '100644', type: 'blob' };
    if (f.delete) entry.sha = null;
    else if (f.sha) entry.sha = f.sha;
    else if (f.base64) {
      const blob = await api('git/blobs', { method: 'POST', body: JSON.stringify({ content: f.base64, encoding: 'base64' }) });
      entry.sha = blob.sha;
    } else entry.content = f.content;
    entries.push(entry);
  }
  const tree = await api('git/trees', { method: 'POST', body: JSON.stringify({ base_tree: snap.tree, tree: entries }) });
  const made = await api('git/commits', { method: 'POST', body: JSON.stringify({ message, tree: tree.sha, parents: [snap.head] }) });
  const { branch } = config();
  await api(`git/refs/heads/${branch.split('/').map(encodeURIComponent).join('/')}`, {
    method: 'PATCH', body: JSON.stringify({ sha: made.sha, force: false }),
  });
  return made.sha;
}
