import { walkTogether } from "./live.js";

const $ = (id) => document.getElementById(id);
const name = { nin: "Nin", emma: "Emma" };
const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};
const niceDate = (d) => d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
const whyNot = (e) => e?.code === "permission-denied"
  ? "This Google account can't change our page. Try the other account, or check the Firebase rules."
  : e?.code === "resource-exhausted"
    ? "Our storage has reached today's limit. Try again tomorrow."
    : "That didn't save. Check your connection and try again.";

/* Days together */
const began = new Date("2026-06-09T12:32:00-04:00");
const countDays = () => {
  const days = Math.max(0, Math.floor((Date.now() - began) / 864e5));
  $("together").textContent = `${days} ${days === 1 ? "day" : "days"} together`;
};
countDays();
setInterval(countDays, 60000);

/* Songs from both profiles, one after another */
const songs = [
  ["Blossom", "../nin-page/assets/music/Blossom.mp3"],
  ["60% Daily Life Leisure", "../emma-page/assets/songs/60%25%20Daily%20Life%20Leisure%20(From%20Zenless%20Zone%20Zero).mp3"],
  ["口の運動", "../emma-page/assets/songs/口の運動.mp3"],
];
let song = 0;
const audio = $("audio");
const volume = $("volume");
try { const kept = localStorage.getItem("bridge-volume"); if (kept !== null) volume.value = kept; } catch { /* storage is off */ }
const setVolume = () => { audio.volume = volume.value / 100; };
setVolume();
// iPhones and iPads only let the side buttons change the volume, so the slider stays away there
const canSetVolume = Math.abs(audio.volume - volume.value / 100) < 0.01;
$("volume-row").hidden = !canSetVolume;
volume.addEventListener("input", () => {
  setVolume();
  try { localStorage.setItem("bridge-volume", volume.value); } catch { /* storage is off */ }
});
async function playSong() {
  if (!audio.src) audio.src = songs[song][1];
  try { await audio.play(); } catch { $("music").textContent = "The song couldn't play"; }
}
$("music").addEventListener("click", () => (audio.paused ? playSong() : audio.pause()));
function skip(by) {
  song = (song + by + songs.length) % songs.length;
  $("song-name").textContent = songs[song][0];
  audio.src = songs[song][1];
  playSong();
}
$("song-next").addEventListener("click", () => skip(1));
$("song-back").addEventListener("click", () => skip(-1));
audio.addEventListener("ended", () => skip(1));
audio.addEventListener("play", () => { $("playing").hidden = false; $("song-name").textContent = songs[song][0]; $("music").textContent = "Pause song"; $("music").setAttribute("aria-pressed", "true"); });
audio.addEventListener("pause", () => { $("playing").hidden = !audio.ended; $("music").textContent = "Play our songs"; $("music").setAttribute("aria-pressed", "false"); });

/* Who is writing: remembered in this browser only */
let me = "nin", chosen = false, live = null;
try {
  const kept = localStorage.getItem("bridge-who");
  if (kept === "nin" || kept === "emma") { me = kept; chosen = true; }
  else if (localStorage.getItem("bridge-me") === "emma") me = "emma";
} catch { /* storage is off */ }
const whoAmI = () => (chosen ? me : null);
function setMe(who, picked) {
  me = who;
  if (picked) {
    chosen = true;
    try { localStorage.setItem("bridge-who", who); } catch { /* storage is off */ }
  }
  document.querySelectorAll("[data-who]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.who === who)));
  $("note-label").textContent = `Write to ${name[who === "nin" ? "emma" : "nin"]}`;
}
setMe(me, false);
document.querySelectorAll("[data-who]").forEach((b) => b.addEventListener("click", () => { setMe(b.dataset.who, true); live?.picked(); }));

/* Photo boxes */
let db = null, canEdit = false, photos = [], hanging = 0, open = null;
const cards = new Map();
const boxes = $("boxes");
// Photos are kept as small JPEGs inside the database
const pictureOf = (p) => (String(p.asset).startsWith("data:image/jpeg;base64,") ? p.asset : "");
const tilt = (id) => ([...id].reduce((n, c) => n + c.charCodeAt(0), 0) % 7) - 3;

function photoCard(id) {
  const img = make("img", { loading: "lazy" });
  const words = make("span"), when = make("small");
  const button = make("button", { type: "button", className: "box" }, img, make("span", { className: "cap" }, words, when));
  button.style.setProperty("--tilt", `${tilt(id)}deg`);
  button.addEventListener("click", () => showPhoto(id));
  return { li: make("li", {}, button), img, words, when, button };
}

function drawBoxes() {
  const ids = new Set(photos.map((p) => p.id));
  cards.forEach((c, id) => { if (!ids.has(id)) { c.li.remove(); cards.delete(id); } });
  photos.forEach((p, i) => {
    let c = cards.get(p.id);
    if (!c) cards.set(p.id, (c = photoCard(p.id)));
    const src = pictureOf(p);
    if (c.img.getAttribute("src") !== src) c.img.src = src;
    c.img.alt = p.caption || "A photo of ours";
    c.words.textContent = p.caption || "Add a caption";
    c.when.textContent = p.date ? niceDate(new Date(`${p.date}T12:00`)) : "";
    if (boxes.children[i] !== c.li) boxes.insertBefore(c.li, boxes.children[i] || null);
  });
  // Always leave room for more
  const room = Math.max(8 - photos.length, 2 + ((4 - ((photos.length + 2) % 4)) % 4));
  while (boxes.children.length > photos.length + room) boxes.lastChild.remove();
  while (boxes.children.length < photos.length + room) {
    const b = make("button", { type: "button", className: "box empty" }, make("span", { className: "gap" }), make("span", { className: "cap" }));
    b.addEventListener("click", () => $("photo-file").click());
    boxes.append(make("li", {}, b));
  }
  [...boxes.children].slice(photos.length).forEach((li, i) => {
    const b = li.firstChild;
    b.disabled = !canEdit || i < hanging;
    b.firstChild.textContent = i < hanging ? "Hanging it up..." : "Add a photo";
  });
}
drawBoxes();

let captionNext = null;
function openForCaption() {
  if (!captionNext || viewer.open || !cards.has(captionNext)) return;
  const id = captionNext;
  captionNext = null;
  showPhoto(id);
}

async function shrink(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const c = make("canvas", { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  const g = c.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bitmap, 0, 0, c.width, c.height);
  // A database entry holds 1 MB at most
  for (const quality of [0.82, 0.7, 0.55, 0.4]) {
    const picture = c.toDataURL("image/jpeg", quality);
    if (picture.length < 900000) return picture;
  }
  throw new Error("too big");
}

async function addPhotos(files) {
  if (!canEdit || !files.length) return;
  const status = $("photo-status");
  status.textContent = "";
  hanging += files.length;
  drawBoxes();
  let added = null;
  for (const file of files) {
    try {
      let picture;
      try { picture = await shrink(file); } catch {
        status.textContent = `${file.name} isn't a picture this page can open. Save it as a JPG or PNG and try again.`;
        continue;
      }
      const ref = db.collection("photos").doc();
      await ref.set({ asset: picture, caption: "", date: "", at: Date.now() });
      added = ref.id;
    } catch (e) { status.textContent = whyNot(e); } finally { hanging--; drawBoxes(); }
  }
  // Ask for the caption as soon as the new photo is on the line
  if (added && files.length === 1) { captionNext = added; openForCaption(); }
}

$("photo-file").addEventListener("change", (e) => { const files = [...e.target.files]; e.target.value = ""; addPhotos(files); });
const zone = $("photos");
zone.addEventListener("dragover", (e) => { e.preventDefault(); if (canEdit) zone.classList.add("dropping"); });
zone.addEventListener("dragleave", (e) => { if (!zone.contains(e.relatedTarget)) zone.classList.remove("dropping"); });
zone.addEventListener("drop", (e) => { e.preventDefault(); zone.classList.remove("dropping"); addPhotos([...e.dataTransfer.files]); });

/* One photo up close */
const viewer = $("viewer"), fields = $("viewer-form").elements, takeDown = $("take-down");
function showPhoto(id) {
  const p = photos.find((x) => x.id === id);
  if (!p) return;
  open = id;
  $("viewer-img").src = pictureOf(p);
  $("viewer-img").alt = p.caption || "A photo of ours";
  fields.caption.value = p.caption || "";
  fields.date.value = p.date || "";
  fields.caption.disabled = fields.date.disabled = !canEdit;
  takeDown.hidden = !canEdit;
  takeDown.textContent = "Take down";
  $("viewer-status").textContent = "";
  viewer.showModal();
}
viewer.addEventListener("close", async () => {
  const p = photos.find((x) => x.id === open);
  const caption = fields.caption.value.trim(), date = fields.date.value;
  open = null;
  if (!p || !canEdit || (caption === (p.caption || "") && date === (p.date || ""))) return;
  try { await db.doc(`photos/${p.id}`).update({ caption, date }); } catch (e) { $("photo-status").textContent = whyNot(e); }
});
viewer.addEventListener("click", (e) => { if (e.target === viewer) viewer.close(); });
takeDown.addEventListener("click", async () => {
  if (takeDown.textContent === "Take down") { takeDown.textContent = "Yes, delete this photo"; return; }
  const p = photos.find((x) => x.id === open);
  if (!p) return;
  takeDown.disabled = true;
  try {
    await db.doc(`photos/${p.id}`).delete();
    open = null;
    viewer.close();
  } catch (e) { $("viewer-status").textContent = whyNot(e); } finally { takeDown.disabled = false; }
});

/* Notes, newest first on each side */
function drawNotes(notes) {
  for (const who of ["nin", "emma"]) {
    const rows = notes.filter((n) => n.from === who).map((n) => {
      const remove = make("button", { type: "button", className: "link", textContent: "Remove" });
      remove.addEventListener("click", async () => {
        if (remove.textContent === "Remove") { remove.textContent = "Remove for good?"; return; }
        try { await db.doc(`notes/${n.id}`).delete(); } catch (e) { $("note-status").textContent = whyNot(e); }
      });
      return make("li", {}, String(n.text), make("small", {}, niceDate(new Date(n.at)), remove));
    });
    if (!rows.length) rows.push(make("li", { className: "none", textContent: `${name[who]} hasn't left a note yet.` }));
    $(`notes-${who}`).replaceChildren(...rows);
  }
}
$("note-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("note-text").value.trim();
  if (!text || !db) return;
  $("note-send").disabled = true;
  try {
    await db.collection("notes").add({ from: me, text, at: Date.now() });
    $("note-text").value = "";
    $("note-status").textContent = `Your note is waiting for ${name[me === "nin" ? "emma" : "nin"]}.`;
  } catch (err) { $("note-status").textContent = whyNot(err); } finally { $("note-send").disabled = false; }
});

/* Plans */
function drawPlans(plans) {
  const rows = plans.map((p) => {
    const lamp = make("button", { type: "button", className: "lamp" });
    lamp.setAttribute("aria-pressed", String(!!p.done));
    lamp.setAttribute("aria-label", `Done: ${p.text}`);
    lamp.addEventListener("click", async () => {
      lamp.disabled = true;
      try { await db.doc(`plans/${p.id}`).update({ done: !p.done }); } catch (e) { $("plan-status").textContent = whyNot(e); lamp.disabled = false; }
    });
    const remove = make("button", { type: "button", className: "link", textContent: "Remove" });
    remove.addEventListener("click", async () => {
      if (remove.textContent === "Remove") { remove.textContent = "Sure?"; return; }
      try { await db.doc(`plans/${p.id}`).delete(); } catch (e) { $("plan-status").textContent = whyNot(e); }
    });
    return make("li", { className: p.done ? "done" : "" }, lamp, make("span", { textContent: p.text }), remove);
  });
  if (!rows.length) rows.push(make("li", { className: "none", textContent: "No plans yet. What should be first?" }));
  $("plans").replaceChildren(...rows);
}
$("plan-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("plan-text").value.trim();
  if (!text || !db) return;
  $("plan-send").disabled = true;
  $("plan-status").textContent = "";
  try { await db.collection("plans").add({ text, done: false, at: Date.now() }); $("plan-text").value = ""; }
  catch (err) { $("plan-status").textContent = whyNot(err); } finally { $("plan-send").disabled = false; }
});

/* Our photos, notes and plans open once one of us signs in */
const signIn = $("sign-in");
let stops = [];

function close(message) {
  live?.stop();
  live = null;
  stops.forEach((stop) => stop());
  stops = [];
  db = null;
  canEdit = false;
  photos = [];
  drawBoxes();
  for (const id of ["notes-nin", "notes-emma", "plans"]) $(id).replaceChildren();
  $("hugs-nin").textContent = $("hugs-emma").textContent = "";
  $("note-send").disabled = $("plan-send").disabled = $("hug").disabled = true;
  $("photo-status").textContent = message;
}

function openMemories(cloud) {
  close("Opening our photo boxes...");
  db = cloud.db;
  const listen = (path, dir, show, status) => stops.push(db.collection(path).orderBy("at", dir).limit(200).onSnapshot(
    (snap) => show(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
    (e) => { $(status).textContent = e.code === "permission-denied"
      ? "This Google account can't open this part. Try the other account, or check the Firebase rules."
      : "This part lost its connection. Reload the page to see it again."; },
  ));

  listen("photos", "asc", (list) => {
    if (!canEdit) $("photo-status").textContent = "";
    canEdit = true;
    photos = list;
    drawBoxes();
    openForCaption();
  }, "photo-status");
  listen("notes", "desc", (list) => { $("note-send").disabled = false; drawNotes(list); }, "note-status");
  listen("plans", "asc", (list) => { $("plan-send").disabled = false; drawPlans(list); }, "plan-status");

  let before = null;
  stops.push(cloud.watchHugs((sent) => {
    $("hug").disabled = false;
    for (const who of ["nin", "emma"]) {
      $(`hugs-${who}`).textContent = `${sent[who]} ${sent[who] === 1 ? "hug" : "hugs"} sent`;
      if (before && sent[who] > before[who]) window.bridgeScene.hug(who);
    }
    before = { ...sent };
  }, () => { $("hug").disabled = true; }));

  live = walkTogether(cloud.walkChannel(() => {
    live?.stop();
    live = null;
    $("live-words").textContent = "Walking together needs the newest Firebase rules.";
    $("live").querySelector("div").hidden = true;
    $("live").hidden = false;
  }), whoAmI);
}

try {
  const cloud = await import("./cloud.js");
  $("hug").addEventListener("click", async () => {
    $("hug").disabled = true;
    try {
      await cloud.sendHug(me);
      $("note-status").textContent = `Hug sent to ${name[me === "nin" ? "emma" : "nin"]}.`;
    } catch (e) { $("note-status").textContent = whyNot(e); } finally { $("hug").disabled = false; }
  });
  signIn.addEventListener("click", async () => {
    const leaving = signIn.textContent === "Sign out";
    try { await (leaving ? cloud.leave() : cloud.enter()); } catch (e) {
      if (e?.code !== "auth/popup-closed-by-user" && e?.code !== "auth/cancelled-popup-request") $("photo-status").textContent = "Google sign-in didn't open. Allow pop-ups for this page and try again.";
    }
  });
  cloud.watchUser((user) => {
    signIn.hidden = false;
    signIn.textContent = user ? "Sign out" : "Sign in with Google";
    if (user) openMemories(cloud);
    else close("Our photos, notes and plans are just for the two of us. Sign in to open them.");
  });
} catch {
  close("Our photos and notes can't be reached right now. Reload the page to try again.");
}
