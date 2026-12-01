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

// files: [{ path, content }] teksti, [{ path, base64 }] kuva, [{ path, delete: true }]
export async function commit(snap, files, message) {
  const entries = [];
  for (const f of files) {
    const entry = { path: f.path, mode: '100644', type: 'blob' };
    if (f.delete) entry.sha = null;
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
