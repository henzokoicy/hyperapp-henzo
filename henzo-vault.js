// Coffre chiffré : tout se passe dans le navigateur. Le mot de passe ne quitte jamais cette page :
// le site, le serveur, Cloudflare et Google ne voient que du contenu illisible.
//
// Format d'un fichier chiffré (HZE1) :
//   en-tête (37 octets) : "HZE1" | version (1 = contenu seul, 2 = nom d'origine chiffré inclus au début du contenu) | itérations PBKDF2 (4, grand-boutiste) | sel (16) | préfixe du nonce (8) | taille des blocs (4)
//   puis des blocs : chaque bloc de 1 Mo de contenu devient (contenu + 16 octets d'authentification), chiffré en AES-256-GCM.
//   nonce d'un bloc = préfixe (8) + numéro du bloc (4). Données authentifiées = en-tête + numéro + indicateur « dernier bloc »,
//   ce qui détecte un fichier tronqué, réordonné ou modifié.
// La clé vient du mot de passe : PBKDF2-SHA256, 600 000 itérations, sel aléatoire.

export const HEADER = 37;
export const CHUNK = 1024 * 1024;
export const TAG = 16;
export const ITERATIONS = 600000;
const MAGIC = [0x48, 0x5a, 0x45, 0x31]; // "HZE1"

export class VaultError extends Error {}

const enc = new TextEncoder();
export const toHex = (u8) => [...u8].map((b) => b.toString(16).padStart(2, '0')).join('');
export const fromHex = (h) => Uint8Array.from(h.match(/../g) || [], (x) => parseInt(x, 16));
export const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

let passphrase = null;
const keyCache = new Map();
export const hasPassphrase = () => passphrase !== null;
export function setPassphrase(p) { passphrase = p === null ? null : String(p).normalize('NFKC'); keyCache.clear(); sessionSalt = null; vaultSalt = null; }
let vaultSalt = null; // sel du coffre : sert à chiffrer les noms des fichiers (une seule dérivation de clé pour tous les noms)

let sessionSalt = null; // un sel par session de travail : le même mot de passe sert à tous les fichiers envoyés ensemble
const getSessionSalt = () => (sessionSalt ??= randomBytes(16));

export async function deriveKey(salt, iterations) {
  if (passphrase === null) throw new VaultError('Le coffre est verrouillé.');
  const id = toHex(salt) + ':' + iterations;
  if (keyCache.has(id)) return keyCache.get(id);
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  keyCache.set(id, key);
  return key;
}

function makeHeader({ iterations = ITERATIONS, salt, prefix, chunk = CHUNK, version = 1 }) {
  const h = new Uint8Array(HEADER);
  const v = new DataView(h.buffer);
  h.set(MAGIC, 0); h[4] = version;
  v.setUint32(5, iterations); h.set(salt, 9); h.set(prefix, 25); v.setUint32(33, chunk);
  return h;
}
export function parseHeader(u8) {
  if (u8.length < HEADER || MAGIC.some((b, i) => u8[i] !== b) || (u8[4] !== 1 && u8[4] !== 2)) throw new VaultError("Ce fichier n'est pas un fichier chiffré Henzo Cloud.");
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const chunk = v.getUint32(33);
  const iterations = v.getUint32(5);
  if (chunk < 1024 || chunk > 64 * 1024 * 1024 || iterations < 1000) throw new VaultError('En-tête du fichier chiffré invalide.');
  return { version: u8[4], iterations, salt: u8.slice(9, 25), prefix: u8.slice(25, 33), chunk, raw: u8.slice(0, HEADER) };
}
const nonce = (prefix, i) => { const n = new Uint8Array(12); n.set(prefix, 0); new DataView(n.buffer).setUint32(8, i); return n; };
const aad = (header, i, final) => { const a = new Uint8Array(HEADER + 5); a.set(header, 0); new DataView(a.buffer).setUint32(HEADER, i); a[HEADER + 4] = final ? 1 : 0; return a; };

/** Taille d'un fichier de `size` octets une fois chiffré. */
export const encryptedSize = (size) => HEADER + Math.max(1, Math.ceil(size / CHUNK)) * TAG + size;

/**
 * Source chiffrée « à la demande » : se comporte comme un fichier (size, name, slice) mais chaque tranche est chiffrée
 * au moment où on la lit. Aucun gros fichier n'est chargé en mémoire d'un coup, et une reprise d'envoi redonne les mêmes octets
 * tant qu'on repart des mêmes paramètres (sel + préfixe).
 */
export async function createEncryptedSource(original, params = {}, meta = null) {
  const salt = params.salt || getSessionSalt();
  const prefix = params.prefix || randomBytes(8);
  const header = makeHeader({ salt, prefix, version: meta ? 2 : 1 });
  // Avec un nom (meta) : il est chiffré dans le fichier lui-même, au début du contenu, pour qu'on le retrouve même sans le site.
  let file = original;
  if (meta) {
    const mb = enc.encode(JSON.stringify(meta));
    const len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, mb.length);
    file = new Blob([len, mb, original]);
  }
  const key = await deriveKey(salt, ITERATIONS);
  const n = Math.max(1, Math.ceil(file.size / CHUNK));
  const plainLen = (i) => (i < n - 1 ? CHUNK : file.size - (n - 1) * CHUNK);
  const start = (i) => HEADER + i * (CHUNK + TAG);
  const cache = new Map();
  async function chunk(i) {
    if (cache.has(i)) return cache.get(i);
    const plain = new Uint8Array(await file.slice(i * CHUNK, i * CHUNK + plainLen(i)).arrayBuffer());
    const out = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce(prefix, i), additionalData: aad(header, i, i === n - 1) }, key, plain));
    cache.set(i, out);
    if (cache.size > 4) cache.delete(cache.keys().next().value);
    return out;
  }
  return {
    name: original.name, type: 'application/octet-stream', lastModified: original.lastModified, originalSize: original.size,
    size: encryptedSize(file.size),
    params: { salt, prefix },
    async slice(a, b) {
      const total = encryptedSize(file.size);
      a = Math.max(0, a); b = Math.min(total, b);
      const parts = [];
      if (a < HEADER) parts.push(header.subarray(a, Math.min(b, HEADER)));
      for (let i = Math.floor((Math.max(a, HEADER) - HEADER) / (CHUNK + TAG)); i < n && start(i) < b; i++) {
        const bytes = await chunk(i);
        parts.push(bytes.subarray(Math.max(a, start(i)) - start(i), Math.min(b, start(i) + bytes.length) - start(i)));
      }
      return new Blob(parts);
    },
  };
}

/** Déchiffre un fichier chiffré (Blob) : renvoie { blob: contenu d'origine, meta: nom d'origine ou null }, ou une erreur claire. */
export async function decryptBlobFull(blob) {
  const head = parseHeader(new Uint8Array(await blob.slice(0, HEADER).arrayBuffer()));
  const key = await deriveKey(head.salt, head.iterations);
  const stride = head.chunk + TAG;
  const body = blob.size - HEADER;
  if (body < TAG) throw new VaultError('Fichier chiffré incomplet.');
  const n = Math.ceil(body / stride);
  const parts = [];
  for (let i = 0; i < n; i++) {
    const s = HEADER + i * stride;
    const ct = new Uint8Array(await blob.slice(s, Math.min(blob.size, s + stride)).arrayBuffer());
    try {
      parts.push(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce(head.prefix, i), additionalData: aad(head.raw, i, i === n - 1) }, key, ct)));
    } catch { throw new VaultError('Mot de passe incorrect, ou fichier abîmé ou incomplet.'); }
  }
  const all = new Blob(parts);
  if (head.version !== 2) return { blob: all, meta: null };
  if (all.size < 4) throw new VaultError('Fichier chiffré incomplet.');
  const len = new DataView(await all.slice(0, 4).arrayBuffer()).getUint32(0);
  if (len > 1024 * 1024 || 4 + len > all.size) throw new VaultError('Nom du fichier chiffré invalide.');
  return { blob: all.slice(4 + len), meta: JSON.parse(await all.slice(4, 4 + len).text()) };
}
export const decryptBlob = async (blob) => (await decryptBlobFull(blob)).blob;

// Témoin du mot de passe : un petit texte chiffré, gardé sur le site, qui permet de vérifier qu'on a tapé le BON mot de passe
// avant de chiffrer quoi que ce soit (une faute de frappe rendrait les fichiers illisibles pour toujours).
const CHECK_TEXT = 'henzo-coffre-ok';
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function makeCheck() {
  vaultSalt = randomBytes(16); // le sel du témoin devient le sel du coffre
  const src = await createEncryptedSource(new Blob([CHECK_TEXT]), { salt: vaultSalt });
  return b64(new Uint8Array(await (await src.slice(0, src.size)).arrayBuffer()));
}
export async function verifyCheck(check) {
  try {
    const raw = unb64(check);
    const ok = (await (await decryptBlob(new Blob([raw]))).text()) === CHECK_TEXT;
    if (ok) vaultSalt = parseHeader(raw).salt;
    return ok;
  } catch { return false; }
}

// Nom et note d'un fichier chiffré : un petit JSON chiffré, gardé sur le site à la place du vrai nom.
export async function encryptMeta(obj) {
  if (!vaultSalt) throw new VaultError('Le coffre est verrouillé.');
  const src = await createEncryptedSource(new Blob([JSON.stringify(obj)]), { salt: vaultSalt });
  return b64(new Uint8Array(await (await src.slice(0, src.size)).arrayBuffer()));
}
export async function decryptMeta(text) { return JSON.parse(await (await decryptBlob(new Blob([unb64(text)]))).text()); }
