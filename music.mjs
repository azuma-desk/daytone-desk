// Apple Music card.
// Two sources:
//  1. Now playing on the owner's iPhone, relayed (encrypted) by Muse in
//     the iCloud payload and delivered here via the "desknowplaying" event.
//  2. An Apple Music share link the owner pastes, played in Apple's embed
//     player inside the desk (full playback when Safari is signed in to
//     Apple Music, preview otherwise).
const $ = id => document.getElementById(id);
const message = text => { $("musicStatus").textContent = text; };

let history = [];
try {
  const saved = JSON.parse(localStorage.getItem("desk-apple-music-recent") || "[]");
  history = saved.filter(t => typeof t?.link === "string" && typeof t?.title === "string").slice(0, 8);
} catch {}
function renderHistory() {
  $("musicRecent").replaceChildren(new Option("リンクを選択", ""),
    ...history.map(t => new Option(t.title, t.link)));
  $("recentWrap").hidden = !history.length;
}
renderHistory();
function remember(link, title) {
  history = [{link, title}, ...history.filter(t => t.link !== link)].slice(0, 8);
  try { localStorage.setItem("desk-apple-music-recent", JSON.stringify(history)); } catch {}
  renderHistory();
}

function parseAppleLink(value) {
  let url;
  try { url = new URL(value.trim()); } catch { throw Error("Apple Musicのリンクを貼ってください。"); }
  if (!["music.apple.com", "embed.music.apple.com"].includes(url.hostname))
    throw Error("music.apple.com の共有リンクを貼ってください。");
  const parts = url.pathname.split("/").filter(Boolean);
  // /{storefront}/{album|playlist|song|station|music-video}/... or /{storefront}/playlist/{name}/{id}
  const kind = parts.find(p => ["album", "playlist", "song", "station", "music-video"].includes(p));
  if (!kind || parts.length < 3) throw Error("曲・アルバム・プレイリストのリンクを貼ってください。");
  const embed = new URL("https://embed.music.apple.com" + url.pathname);
  const songId = url.searchParams.get("i");
  if (songId) embed.searchParams.set("i", songId);
  embed.searchParams.set("app", "music");
  const name = decodeURIComponent(parts[parts.indexOf(kind) + 1] || "").replaceAll("-", " ");
  return {link: url.href, embed: embed.href, kind, name};
}

let embedOpen = false;
function stopPlayer() {
  embedOpen = false;
  $("musicTransport").hidden = false;
  $("frameSlot").replaceChildren();
  $("deskPlayer").hidden = true;
  $("musicCard").classList.remove("is-playing");
  renderNowPlaying();
}
function playLink(value) {
  let parsed;
  try { parsed = parseAppleLink(value); } catch (e) { message(e.message); return; }
  const frame = document.createElement("iframe");
  frame.title = "Apple Music プレーヤー";
  frame.allow = "autoplay *; encrypted-media *; fullscreen *";
  frame.height = parsed.kind === "song" ? "150" : "450";
  frame.src = parsed.embed;
  $("frameSlot").replaceChildren(frame);
  $("deskPlayer").hidden = false;
  embedOpen = true;
  $("musicTransport").hidden = true;
  $("musicCard").classList.add("is-playing");
  setCaption(parsed.name || "Apple Music", "デスク内で再生中（埋め込みプレーヤー）");
  showCover("");
  remember(parsed.link, parsed.name || parsed.link);
  message("");
  if ($("musicPanel").open) $("musicPanel").close();
}

// --- Now playing (relayed from iPhone) ---
let nowPlaying = null;
function setCaption(title, meta) {
  $("musicCaption").textContent = title;
  $("musicCaption").title = title;
  $("musicMeta").textContent = meta || "";
}
function showCover(url) {
  const img = $("recordCover");
  if (url && img.getAttribute("src") === url) { img.hidden = false; return; }
  img.hidden = true;
  if (url) img.src = url; else img.removeAttribute("src");
}
$("recordCover").onload = () => { $("recordCover").hidden = false; };
$("recordCover").onerror = () => { $("recordCover").hidden = true; };

const fmtTime = sec => Math.floor(sec / 60) + ":" + String(Math.floor(sec % 60)).padStart(2, "0");
function renderNowPlaying() {
  if (embedOpen) return;
  const bar = $("musicProgressBar");
  if (!nowPlaying?.title) {
    setCaption("iPhoneで再生中の曲をここに表示", "Apple Musicで再生すると同期されます");
    $("musicCard").classList.remove("is-playing");
    showCover("");
    bar.style.width = "0";
    return;
  }
  const ageSec = Math.max(0, (Date.now() - (nowPlaying.updatedAt || 0)) / 1000);
  const fresh = ageSec < 900;
  const playing = Boolean(nowPlaying.playing) && fresh;
  const artist = [nowPlaying.artist, nowPlaying.album].filter(Boolean).join(" · ");
  const clock = new Date(nowPlaying.updatedAt).toLocaleTimeString("ja-JP",
    {hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tokyo"});
  setCaption(nowPlaying.title,
    (artist ? artist + "　" : "") + (playing ? "再生中" : nowPlaying.playing ? "同期時点では再生中" : "一時停止") + " · " + clock + "時点");
  $("musicCard").classList.toggle("is-playing", playing);
  $("musicPlayIcon").setAttribute("d", playing ? "M7 5h4v14H7zM13 5h4v14h-4z" : "M8 5v14l11-7z");
  showCover(nowPlaying.artwork || "");
  if (nowPlaying.duration > 0 && nowPlaying.position != null) {
    const pos = Math.min(nowPlaying.duration,
      nowPlaying.position + (playing ? ageSec : 0));
    bar.style.width = (pos / nowPlaying.duration * 100) + "%";
    bar.title = fmtTime(pos) + " / " + fmtTime(nowPlaying.duration);
  } else {
    bar.style.width = "0";
  }
}
document.addEventListener("desknowplaying", e => { nowPlaying = e.detail; renderNowPlaying(); });
setInterval(() => { if (!document.hidden) renderNowPlaying(); }, 5000);
renderNowPlaying();

// --- Picker wiring ---
function openPicker() {
  if ($("musicPanel").open) return;
  message("");
  $("musicURL").value = history[0]?.link || "";
  $("musicPanel").showModal();
}
$("musicToggle").onclick = openPicker;
// Tapping the card (outside its buttons) opens Apple Music.
function openAppleMusic() { location.href = "https://music.apple.com/jp/"; }
$("recordLink").onclick = openAppleMusic;
$("recordLink").setAttribute("aria-label", "Apple Musicを開く");
$("musicCard").addEventListener("click", e => {
  if (e.target.closest("button")) return;
  openAppleMusic();
});
$("musicCard").style.cursor = "pointer";
$("musicClose").onclick = () => $("musicPanel").close();
$("musicForm").onsubmit = e => { e.preventDefault(); playLink($("musicURL").value); };
$("musicRecent").onchange = e => { if (e.target.value) playLink(e.target.value); };
$("stopDeskPlayer").onclick = () => { stopPlayer(); $("recordLink").focus({preventScroll: true}); };
document.addEventListener("deskprivacy", () => {
  if (embedOpen) stopPlayer();
  if ($("musicPanel").open) $("musicPanel").close();
});

// --- Transport controls via iOS Shortcuts ---
// A web page cannot control the Music app directly, so the buttons run
// user-created shortcuts on this device (setup steps are in the picker).
const shortcutFor = {prev: "DAYTONE前", playpause: "DAYTONE再生", next: "DAYTONE次"};
function runShortcut(name) {
  location.href = "shortcuts://run-shortcut?name=" + encodeURIComponent(name);
}
$("musicPrev").onclick = () => runShortcut(shortcutFor.prev);
$("musicPlayPause").onclick = () => runShortcut(shortcutFor.playpause);
$("musicNext").onclick = () => runShortcut(shortcutFor.next);
