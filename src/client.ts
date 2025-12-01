import PartySocket from "https://cdn.jsdelivr.net/npm/partysocket/+esm";
import QRCode from "https://cdn.jsdelivr.net/npm/qrcode/+esm";

// Host and party configuration
const HOST = ['localhost', '127.0.0.1'].some(element => window.location.hostname.includes(element))
  ? 'localhost:1999'
  : __PARTYKIT_HOST__;
const PARTY = "main"; // change if using a non-default party

// DOM elements
const generateBtn = document.getElementById('generate') as HTMLButtonElement;
const showPinBtn = document.getElementById('showPinBtn') as HTMLButtonElement;
const linkArea = document.getElementById('linkArea') as HTMLDivElement;
const joinUrlSpan = document.getElementById('joinUrl') as HTMLSpanElement;
const qrCanvas = document.getElementById('qr') as HTMLCanvasElement;
const pinSection = document.getElementById('pinSection') as HTMLDivElement;
const pinInput = document.getElementById('pinInput') as HTMLInputElement;
const joinByPin = document.getElementById('joinByPin') as HTMLButtonElement;
const status = document.getElementById('status') as HTMLParagraphElement;

let senderWs: PartySocket | null = null;
let myPin: string | null = null;

// --- HELPERS ---
function randomPin(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Simple UUID v4 generator
function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = crypto.getRandomValues(new Uint8Array(1))[0] % 16;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// --- Generate session ID immediately on page load ---
const mySessionId = generateUUID();
const sessionIdSpan = document.getElementById('sessionId') as HTMLSpanElement;
sessionIdSpan.textContent = mySessionId;
console.log("Host session ID:", mySessionId);

// --- SENDER FLOW ---
generateBtn.onclick = async () => {
  myPin = randomPin();
  const url = `${location.origin}${location.pathname}?pin=${myPin}`;

  joinUrlSpan.textContent = url;
  linkArea.classList.remove('hidden');

  await QRCode.toCanvas(qrCanvas, url);

  console.log("Connecting as sender, room:", myPin);

  if (senderWs) senderWs.close();
  senderWs = new PartySocket({
    host: HOST,
    room: myPin,
    party: PARTY
  });

  senderWs.addEventListener('open', () => {
    console.log("[Sender] Connected to room:", myPin);
  });

  senderWs.addEventListener('message', (evt) => {
    const msg = JSON.parse(evt.data);
    console.log("[Sender] got message:", msg);

    if (msg.type === "request_session") {
      console.log("[Sender] sending session payload back:", mySessionId);
      senderWs!.send(JSON.stringify({
        type: "session_payload",
        payload: { sessionId: mySessionId }
      }));
    }
  });

  senderWs.addEventListener('close', () => {
    console.log("[Sender] Connection closed");
  });
};

// --- RECEIVER FLOW ---
function joinToRoom(pin: string) {
  if (!pin) return;

  console.log("Connecting as receiver to room:", pin);

  const ws2 = new PartySocket({
    host: HOST,
    room: pin,
    party: PARTY
  });

  ws2.addEventListener('open', () => {
    console.log("[Receiver] Connected, requesting session");
    ws2.send(JSON.stringify({ type: "request_session" }));
  });

  ws2.addEventListener('message', (evt) => {
    const msg = JSON.parse(evt.data);
    console.log("[Receiver] got:", msg);
    if (msg.type === "session_payload") {
      status.textContent = `Received session: ${msg.payload.sessionId}`;
    }
  });

  ws2.addEventListener('close', () => {
    console.log("[Receiver] Connection closed");
  });
}

joinByPin.onclick = () => joinToRoom(pinInput.value.trim());

// --- SHOW PIN INPUT ---
showPinBtn.onclick = () => {
  pinSection.classList.remove('hidden');
};

// --- AUTO JOIN IF URL HAS ?pin= ---
const params = new URLSearchParams(window.location.search);
const urlPin = params.get("pin");
if (urlPin) {
  pinSection.classList.remove('hidden'); // show input/status
  pinInput.value = urlPin; // optional pre-fill
  joinToRoom(urlPin);
}
