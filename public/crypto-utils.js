// crypto-utils.js
// [Uses WebCrypto; works in modern browsers]

export async function generateECDHKeyPair() {
  return await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true, // extractable public key
    ["deriveKey"]
  );
}

export async function exportPublicKey(key) {
  const raw = await crypto.subtle.exportKey("raw", key);
  return arrayBufferToBase64(raw);
}

export async function importPublicKey(base64Raw) {
  const raw = base64ToArrayBuffer(base64Raw);
  return await crypto.subtle.importKey(
    "raw",
    raw,
    { name: "ECDH", namedCurve: "P-256" },
    true,
    []
  );
}

export async function deriveSharedKey(privateKey, peerPublicKey) {
  // derive a 256-bit AES-GCM key via HKDF(SHA-256)
  const derived = await crypto.subtle.deriveBits(
    {
      name: "ECDH",
      public: peerPublicKey
    },
    privateKey,
    256
  ); // returns ArrayBuffer

  // HKDF [use derived bits as input keying material]
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const info = new TextEncoder().encode("partykit-session-transfer");

  const baseKey = await crypto.subtle.importKey(
    "raw",
    derived,
    "HKDF",
    false,
    ["deriveKey"]
  );

  const aesKey = await crypto.subtle.deriveKey(
    {
      name: "HKDF",
      salt,
      info,
      hash: "SHA-256"
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );

  // We'll need to send salt to peer as part of handshake (base64)
  return { aesKey, salt: arrayBufferToBase64(salt.buffer) };
}

export async function encrypt(aesKey, plaintext) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = new TextEncoder().encode(plaintext);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aesKey, enc);
  return { iv: arrayBufferToBase64(iv.buffer), ciphertext: arrayBufferToBase64(ct) };
}

export async function decrypt(aesKey, ivB64, ctB64) {
  const iv = base64ToArrayBuffer(ivB64);
  const ct = base64ToArrayBuffer(ctB64);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, aesKey, ct);
  return new TextDecoder().decode(plain);
}

/* small helpers */
function arrayBufferToBase64(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}
function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
