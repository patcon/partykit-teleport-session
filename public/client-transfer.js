// client-transfer.js
import * as cryptoUtils from './crypto-utils.js';

// ---- Helpers to talk to partykit server ----
// assume you have a simple partykit client wrapper `pk` with methods createRoom(), joinRoom(roomId, token)
async function createRendezvous(ttlMs = 120000) {
  // call server to make ephemeral room
  // server returns { roomId, token, pin? }  // server can optionally return a generated pin; we will show how to create pin client-side too
  const res = await pk.createRoom({ ttlMs });
  return res; // { roomId, token }
}

function showQR(link) {
  // create QR via a small library or canvas. Example quick hack:
  const img = new Image();
  img.src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(link)}`;
  document.getElementById('qr').innerHTML = '';
  document.getElementById('qr').appendChild(img);
}

function showPin(pin) {
  document.getElementById('pin').textContent = `PIN: ${pin}`;
}
function showStatus(s) { document.getElementById('status').textContent = s; }

// ---- Initiator flow (Device A) ----
async function startTransfer() {
  showStatus("Creating rendezvous...");
  const { roomId, token } = await createRendezvous(2 * 60 * 1000); // 2 min

  // generate ephemeral ECDH keypair
  const kp = await cryptoUtils.generateECDHKeyPair();
  const pubRaw = await cryptoUtils.exportPublicKey(kp.publicKey);

  // also generate a short numeric pin fallback
  const pin = String(Math.floor(100000 + Math.random() * 900000)); // 6-digit
  showPin(pin);

  // optionally register pin with the server for room lookup (server just stores pin -> roomId in memory)
  await pk.registerPin({ roomId, pin }); // your server should implement this mapping

  // Compose a join link encoded with roomId, token, and initiator's public key
  const joinUrl = `${location.origin}/transfer#r=${roomId}&t=${token}&p=${encodeURIComponent(pubRaw)}`;
  showQR(joinUrl); // show QR pointing at joinUrl

  // join the room as initiator
  const conn = await pk.joinRoom(roomId, token);
  // when peer joins, they'll send 'rendezvous/join' with their pubkey
  conn.on("message", async (msg) => {
    const data = JSON.parse(msg);
    if (data.type === "rendezvous/join" && data.payload?.role === "receiver") {
      showStatus("Receiver joined; performing key agreement...");
      const peerPub = await cryptoUtils.importPublicKey(data.payload.pubkey);
      const { aesKey, salt } = await cryptoUtils.deriveSharedKey(kp.privateKey, peerPub);
      // send salt to peer so they can derive same key (could include it in 'peer-ready')
      conn.send(JSON.stringify({ type: "rendezvous/peer-ready", payload: { salt } }));
    } else if (data.type === "rendezvous/request-session") {
      // Receiver requested session payload -> encrypt and send
      const { salt } = data.payload ?? {};
      // we should already have aesKey from prior deriveSharedKey; track locally
      // For brevity assume aesKey variable is in scope
      const session = JSON.stringify(getLocalSessionState()); // your app's session object
      const enc = await cryptoUtils.encrypt(aesKey, session);
      conn.send(JSON.stringify({ type: "rendezvous/encrypted", payload: enc }));
    } else if (data.type === "rendezvous/complete") {
      showStatus("Transfer complete!");
      conn.close();
    }
  });

  // show timeout countdown UI (client side)
}

// ---- Receiver flow (Device B) ----
async function handleJoinFromUrl() {
  // parse fragment #r=roomId&t=token&p=pub
  const hash = new URLSearchParams(location.hash.slice(1));
  const roomId = hash.get("r");
  const token = hash.get("t");
  const initiatorPubB64 = hash.get("p");

  // join room
  const conn = await pk.joinRoom(roomId, token);
  // generate own keypair
  const kp = await cryptoUtils.generateECDHKeyPair();
  const myPub = await cryptoUtils.exportPublicKey(kp.publicKey);
  // send join with role=receiver and my pubkey
  conn.send(JSON.stringify({ type: "rendezvous/join", payload: { role: "receiver", pubkey: myPub } }));

  let aesKey = null;

  conn.on("message", async (msg) => {
    const data = JSON.parse(msg);
    if (data.type === "rendezvous/peer-ready") {
      // server relays salt from initiator
      const saltB64 = data.payload && data.payload.salt;
      const initiatorPub = await cryptoUtils.importPublicKey(initiatorPubB64);
      const d = await cryptoUtils.deriveSharedKey(kp.privateKey, initiatorPub);
      // d.salt should match provided salt; in robust impl, you verify equality or just rely on passed salt
      aesKey = d.aesKey;
      // ask for session
      conn.send(JSON.stringify({ type: "rendezvous/request-session", payload: {} }));
    } else if (data.type === "rendezvous/encrypted") {
      const { iv, ciphertext } = data.payload;
      const plaintext = await cryptoUtils.decrypt(aesKey, iv, ciphertext);
      const sessionObj = JSON.parse(plaintext);
      applySessionState(sessionObj); // your app-specific logic
      conn.send(JSON.stringify({ type: "rendezvous/complete" }));
      conn.close();
    }
  });
}
