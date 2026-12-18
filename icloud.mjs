// iCloud (via Muse) encrypted data loader.
// The payload at ./api/icloud is AES-GCM encrypted with a passphrase the
// owner enters once on this device; the public repository only ever holds
// ciphertext.
const PASS_KEY = "desk-icloud-pass";
export const savedPassphrase = () => localStorage.getItem(PASS_KEY) || "";
export const storePassphrase = pass => localStorage.setItem(PASS_KEY, pass);
export const forgetPassphrase = () => localStorage.removeItem(PASS_KEY);

const b64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

async function deriveKey(passphrase, salt, iterations) {
  const material = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    {name: "PBKDF2", salt, iterations, hash: "SHA-256"},
    material, {name: "AES-GCM", length: 256}, false, ["decrypt"]);
}

export async function loadIcloud(passphrase = savedPassphrase()) {
  if (!passphrase) throw new Error("合言葉が未入力です");
  const response = await fetch("./api/icloud", {cache: "no-store"});
  if (!response.ok) throw new Error("iCloudデータを取得できませんでした");
  const payload = await response.json();
  const key = await deriveKey(passphrase, b64(payload.salt), payload.iterations || 210000);
  let plain;
  try {
    plain = await crypto.subtle.decrypt(
      {name: "AES-GCM", iv: b64(payload.iv)}, key, b64(payload.data));
  } catch {
    throw new Error("合言葉が違うようです");
  }
  const data = JSON.parse(new TextDecoder().decode(plain));
  return {
    events: Array.isArray(data.events) ? data.events : [],
    tasks: Array.isArray(data.tasks) ? data.tasks : [],
    lists: Array.isArray(data.lists) ? data.lists : [{id: "icloud", title: "リマインダー"}],
    updatedAt: data.updatedAt || null,
    remindersUpdatedAt: data.remindersUpdatedAt || null,
    nowPlaying: data.nowPlaying || null
  };
}
