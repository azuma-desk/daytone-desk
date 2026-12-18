import {day} from "./model.mjs?v=20261218f";
import {deadline, todayRecord} from "./focus-model.mjs?v=20261218f";

const $ = id => document.getElementById(id);
const root = document.documentElement;
const dial = $("orbit");
const activeKey = "desk-focus-active";
const historyPrefix = "desk-focus-log-";
const read = key => {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
};
function setView(key,value) {
  root.dataset[key] = value;
  localStorage.setItem("desk-view-"+key,value);
}
function updateAppearance() {
  const theme = root.dataset.theme || "concrete";
  document.querySelectorAll("[data-skin]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.skin === theme)));
  $("clockSize").value = root.dataset.clockSize || "standard";
  $("showGraph").checked = root.dataset.hideGraph !== "yes";
  $("showProgress").checked = root.dataset.hideProgress !== "yes";
  const filming = root.dataset.privacy === "on";
  $("privacy").textContent = filming ? "撮影モードを終了" : "撮影モード";
  $("privacy").setAttribute("aria-pressed",String(filming));
  if (filming) document.dispatchEvent(new Event("deskprivacy"));
}
$("privacy").onclick = () => {
  setView("privacy",root.dataset.privacy === "on" ? "off" : "on");
  updateAppearance();
};
$("appearance").onclick = () => { updateAppearance(); $("viewDialog").showModal(); };
$("closeView").onclick = () => $("viewDialog").close();
document.querySelectorAll("[data-skin]").forEach(button => button.onclick = () => {
  setView("theme",button.dataset.skin); updateAppearance();
});
$("clockSize").onchange = e => setView("clockSize",e.target.value);
$("showGraph").onchange = e => setView("hideGraph",e.target.checked ? "" : "yes");
$("showProgress").onchange = e => setView("hideProgress",e.target.checked ? "" : "yes");
updateAppearance();


// --- Focus duration dial around the centre time display ---
// Dragging in a circle around the time sets the duration in 1-minute
// steps (one full turn = 60 minutes, 0-240). Starts at 0 on every load.
const minutesKey = "desk-focus-minutes";
const formatMinutes = m => m < 60 ? m + "分" : Math.floor(m/60) + "時間" + (m % 60 ? (m % 60) + "分" : "");
let focusMinutes = 0;
try { localStorage.setItem(minutesKey, "0"); } catch {}
let dialAccum = 0;
const dialArea = document.querySelector(".dial");
dialArea.setAttribute("role", "slider");
dialArea.setAttribute("tabindex", "0");
dialArea.setAttribute("aria-label", "集中時間（時間の周りを回して設定）");
dialArea.setAttribute("aria-valuemin", "0");
dialArea.setAttribute("aria-valuemax", "240");
function placeKnob() {
  const knob = $("dialKnob"), r = dial.getBoundingClientRect(), area = dialArea.getBoundingClientRect();
  if (!r.width || !area.width) return;
  const cx = r.left - area.left + r.width / 2, cy = r.top - area.top + r.height / 2;
  const radius = Math.min(r.width, r.height) * 0.251;
  const a = (focusMinutes * 6 - 90) * Math.PI / 180;
  knob.style.left = (cx + radius * Math.cos(a)) + "px";
  knob.style.top = (cy + radius * Math.sin(a)) + "px";
}
function renderDial() {
  const quick = $("quickFocus");
  quick.textContent = focusMinutes > 0 ? formatMinutes(focusMinutes) + "集中する" : "ダイヤルで時間を設定";
  quick.disabled = focusMinutes === 0;
  $("dialHint").hidden = focusMinutes > 0 || Boolean(read(activeKey));
  dialArea.setAttribute("aria-valuenow", String(focusMinutes));
  dialArea.setAttribute("aria-valuetext", formatMinutes(focusMinutes));
  if (!read(activeKey)) $("focusDigits").textContent = formatMinutes(focusMinutes);
  $("dialLabel").textContent = "集中タイマー";
  $("dialValue").textContent = formatMinutes(focusMinutes);
  $("dialUnit").textContent = "";
  dial.dataset.minutes = String(focusMinutes);
  dial.dispatchEvent(new Event("countdownchange"));
  placeKnob();
}
function setFocusMinutes(m) {
  focusMinutes = Math.min(240, Math.max(0, Math.round(m)));
  dialAccum = focusMinutes;
  try { localStorage.setItem(minutesKey, String(focusMinutes)); } catch {}
  renderDial();
}
{
  let dragging = false, lastAngle = 0;
  const angleOf = e => {
    const r = dial.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height/2), e.clientX - (r.left + r.width/2)) * 180 / Math.PI;
  };
  dialArea.addEventListener("pointerdown", e => {
    if (e.target.closest("button") || read(activeKey)) return;
    dragging = true; lastAngle = angleOf(e); dialAccum = focusMinutes;
    dialArea.focus({preventScroll: true});
    dialArea.setPointerCapture(e.pointerId);
    dialArea.classList.add("dial-dragging");
    e.preventDefault();
  });
  dialArea.addEventListener("pointermove", e => {
    if (!dragging) return;
    let delta = angleOf(e) - lastAngle;
    if (delta > 180) delta -= 360; if (delta < -180) delta += 360;
    lastAngle = angleOf(e);
    dialAccum = Math.min(240, Math.max(0, dialAccum + delta / 6));
    const m = Math.round(dialAccum);
    if (m !== focusMinutes) {
      focusMinutes = m;
      try { localStorage.setItem(minutesKey, String(m)); } catch {}
      renderDial();
    }
  });
  const endDrag = () => { dragging = false; dialAccum = focusMinutes; dialArea.classList.remove("dial-dragging"); };
  dialArea.addEventListener("pointerup", endDrag);
  dialArea.addEventListener("pointercancel", endDrag);
  dialArea.addEventListener("wheel", e => {
    if (read(activeKey)) return;
    e.preventDefault();
    setFocusMinutes(focusMinutes + (e.deltaY < 0 ? 1 : -1));
  }, {passive: false});
  dialArea.addEventListener("keydown", e => {
    const step = e.shiftKey ? 10 : 1;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") { setFocusMinutes(focusMinutes + step); e.preventDefault(); }
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") { setFocusMinutes(focusMinutes - step); e.preventDefault(); }
  });
  window.addEventListener("resize", placeKnob);
}

function metrics() {
  const sessions = Object.keys(localStorage).filter(key => key.startsWith(historyPrefix)).map(read).filter(Boolean);
  const result = todayRecord(sessions,Date.now());
  const completed = dial.dataset.completed;
  return {...result,tasks: completed == null || completed === "" ? null : Number(completed)};
}
function updateRecap() {
  const {minutes,count,tasks} = metrics();
  $("recapDate").textContent = day().replaceAll("-",".");
  $("recapMinutes").textContent = minutes+"分";
  $("recapSessions").textContent = count+"回";
  $("recapTasks").textContent = tasks === null ? "未取得" : tasks+"件";
}
function updateSchedule() {
  updateRecap();
}
function showTimer(active) {
  root.toggleAttribute("data-focusing",Boolean(active));
  $("focusForm").hidden = Boolean(active);
  if(active)$("focusSettings").open=false;
  $("activeFocus").hidden = !active;
  $("activeTitle").textContent = active?.title || "";
  const remaining = active ? Math.max(0,Math.ceil((active.end-Date.now())/1000)) : 0;
  $("focusDigits").textContent = active ? (remaining >= 3600 ? Math.floor(remaining/3600)+":"+String(Math.floor(remaining%3600/60)).padStart(2,"0")+":"+String(remaining%60).padStart(2,"0") : Math.floor(remaining/60)+":"+String(remaining%60).padStart(2,"0")) : formatMinutes(focusMinutes);
  if (active) dial.dataset.focusMarks = Math.min(60,Math.ceil(remaining*60000/(active.end-active.start)));
  else delete dial.dataset.focusMarks;
  $("dialKnob").hidden = Boolean(active);
  if (!active) renderDial();
  dial.dispatchEvent(new Event("countdownchange"));
}
const exclusive = fn => navigator.locks ? navigator.locks.request("desk-focus",fn) : Promise.resolve().then(fn);
function archive(active,end) {
  localStorage.setItem(historyPrefix+active.id,JSON.stringify({start:active.start,end:Math.min(active.end,Math.max(active.start,end))}));
  localStorage.removeItem(activeKey);
}
function reportFailure() { $("focusNotice").textContent = "端末に記録できませんでした。ブラウザの保存設定を確認してください。"; }
async function start(title,choice,time) {
  if (choice === "0") {
    $("focusNotice").textContent = "時間の周りのダイヤルを回して集中時間を設定してください。";
    return;
  }
  try {
    await exclusive(() => {
      const now = Date.now(), previous = read(activeKey);
      if (previous && previous.end > now) {
        $("focusNotice").textContent = "進行中の集中タイマーがあります。"; showTimer(previous); return;
      }
      if (previous) archive(previous,previous.end);
      const end = deadline(choice,now,Number(dial.dataset.nextTarget),time);
      if (!end) { $("focusNotice").textContent = "ダイヤルで集中時間を設定してください。"; return; }
      const active = {id:crypto.randomUUID(),title:title.trim()||"集中時間",start:now,end};
      localStorage.setItem(activeKey,JSON.stringify(active));
      $("focusNotice").textContent = ""; showTimer(active); updateRecap();
    });
  } catch { reportFailure(); }
}
let ending = false;
async function finish(id,automatic) {
  if (ending) return;
  ending = true;
  try {
    await exclusive(() => {
      const active = read(activeKey);
      if (active?.id === id && (!automatic || active.end <= Date.now())) {
        archive(active,Date.now());
        $("focusNotice").textContent = "集中時間を記録しました。";
        $("focusTitle").value = "";
      }
      showTimer(read(activeKey)); updateRecap();
    });
  } catch { reportFailure(); } finally { ending = false; }
}
function tick() {
  const active = read(activeKey);
  if (active && active.end <= Date.now()) { finish(active.id,true); return; }
  showTimer(active);
}
$("quickFocus").onclick = () => start($("focusTitle").value,String(focusMinutes),"");
$("adjustFocus").onclick = () => {
  const details=$("focusSettings");
  details.open=true;
  $("focusTitle").focus();
};
$("focusForm").onsubmit = e => { e.preventDefault(); start($("focusTitle").value, String(focusMinutes), ""); };
$("finishFocus").onclick = () => {const active = read(activeKey); if(active) finish(active.id,false);};
document.addEventListener("desktaskfocus",e => {
  $("focusTitle").value = e.detail;
  if (focusMinutes === 0) { $("focusNotice").textContent = "時間の周りのダイヤルを回して集中時間を設定してください。"; dialArea.focus(); return; }
  start(e.detail,String(focusMinutes),"");
});
document.addEventListener("deskschedule",updateSchedule);
document.addEventListener("visibilitychange",() => { if(!document.hidden){ tick(); updateSchedule(); } });
window.addEventListener("pageshow",() => {tick(); updateSchedule();});
window.addEventListener("storage",e => {
  if (!e.key || e.key === activeKey || e.key.startsWith(historyPrefix)) { tick(); updateRecap(); }
});
renderDial(); updateSchedule(); tick();
setInterval(() => { if(!document.hidden)tick(); },1000);

$("saveRecap").onclick = async () => {
  const {minutes,count,tasks} = metrics();
  const c = document.createElement("canvas"); c.width=1080; c.height=1350;
  const ctx = c.getContext("2d");
  if (!ctx) { $("exportStatus").textContent="画像を生成できませんでした。"; return; }
  const gradient = ctx.createLinearGradient(0,0,1080,1350);
  gradient.addColorStop(0,"#323632"); gradient.addColorStop(1,"#121412");
  ctx.fillStyle=gradient; ctx.fillRect(0,0,1080,1350);
  function line(text,x,y,size,color="#eeeFEB") {
    ctx.fillStyle=color; ctx.font=size+"px -apple-system, sans-serif"; ctx.fillText(text,x,y);
  }
  line("DAYTONE",78,126,38); line(day().replaceAll("-","."),78,191,34,"#c3c8c0");
  ctx.strokeStyle="#687167"; ctx.lineWidth=2;
  for(let i=0;i<5;i++){ctx.beginPath();ctx.ellipse(540,568,358-i*11,301-i*11,-.36,0,Math.PI*2);ctx.stroke();}
  ctx.textAlign="center"; line("今日の集中時間",540,497,38); line(String(minutes),540,646,130); line("分",540,717,36);
  ctx.textAlign="left"; ctx.fillStyle="#727971";ctx.fillRect(78,990,924,2);
  line("集中セッション",78,1078,34,"#bfc6bd");line("完了タスク",600,1078,34,"#bfc6bd");
  line(count+" 回",78,1198,74);line(tasks===null?"未取得":tasks+" 件",600,1198,tasks===null?54:74);
  try {
    const blob=await new Promise(resolve=>c.toBlob(resolve,"image/png"));
    if(!blob)throw Error();
    const url=URL.createObjectURL(blob), link=document.createElement("a");
    link.href=url;link.download="DAYTONE-"+day()+".png";document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    $("exportStatus").textContent="保存用の画像を作成しました。";
  }catch{$("exportStatus").textContent="画像を保存できませんでした。";}
};
