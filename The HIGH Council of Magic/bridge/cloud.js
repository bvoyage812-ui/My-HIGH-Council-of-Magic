// The bridge's shared storage, in the same Firebase project as the hugs.
import { auth, db as store, googleProvider } from "../firebase-init.js";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

// Names in the database. The Firestore rules must let both of us use them.
const NAMES = { photos: "bridgePhotos", notes: "bridgeNotes", plans: "bridgePlans" };
const hugState = doc(store, "hugs", "state");

const entry = (ref) => ({
  id: ref.id,
  set: (data) => setDoc(ref, data),
  update: (data) => updateDoc(ref, data),
  delete: () => deleteDoc(ref),
});

function shelf(path, rules = []) {
  const where = collection(store, NAMES[path]);
  return {
    doc: () => entry(doc(where)),
    add: (data) => addDoc(where, data),
    orderBy: (field, direction) => shelf(path, [...rules, orderBy(field, direction)]),
    limit: (count) => shelf(path, [...rules, limit(count)]),
    onSnapshot: (next, error) => onSnapshot(query(where, ...rules), next, error),
  };
}

export const db = {
  collection: (path) => shelf(path),
  doc: (path) => {
    const [name, id] = path.split("/");
    return entry(doc(store, NAMES[name], id));
  },
};

export const watchUser = (next) => onAuthStateChanged(auth, next);
export const enter = () => signInWithPopup(auth, googleProvider);
export const leave = () => signOut(auth);

// Same counters as the hug buttons on both profiles
export const watchHugs = (next, error) => onSnapshot(hugState, (snap) => {
  const data = snap.data() ?? {};
  next({ nin: Number(data.emmaReceived) || 0, emma: Number(data.ninReceived) || 0 });
}, error);

export const sendHug = (from) => runTransaction(store, async (transaction) => {
  const data = (await transaction.get(hugState)).data() ?? {};
  transaction.set(hugState, {
    total: (Number(data.total) || 0) + 1,
    ninReceived: (Number(data.ninReceived) || 0) + (from === "emma" ? 1 : 0),
    emmaReceived: (Number(data.emmaReceived) || 0) + (from === "nin" ? 1 : 0),
    lastSender: from,
    updatedAt: serverTimestamp(),
  });
});

// Everyone on the bridge right now, one short-lived entry per open page
export function walkChannel(onDenied) {
  const where = collection(store, "bridgeWalk");
  const mine = doc(where);
  const heard = new Map(); // id: { at, since }
  // A reload can leave this tab's previous entry behind for a moment
  let old = null;
  try { old = sessionStorage.getItem("bridge-walk"); sessionStorage.setItem("bridge-walk", mine.id); } catch { /* storage is off */ }
  if (old) deleteDoc(doc(store, "bridgeWalk", old)).catch(() => {});
  let others = [], last = null, next = () => {}, busy = false, waiting = false, over = false;

  // One write at a time, always ending with the newest state
  async function write() {
    if (busy) { waiting = true; return; }
    if (over || !last || document.hidden) return;
    busy = true;
    try { await setDoc(mine, { ...last, at: Date.now() }); } catch { /* the listener reports trouble */ }
    busy = false;
    if (waiting) { waiting = false; write(); }
  }
  const forget = () => deleteDoc(mine).catch(() => {});
  const show = () => next(others.filter((o) => performance.now() - heard.get(o.id).since < 60000));

  return {
    every: 500,
    send(state) { last = state; write(); },
    listen(callback) {
      next = callback;
      const stopListening = onSnapshot(where, (snap) => {
        others = [];
        for (const d of snap.docs) {
          if (d.id === mine.id || d.id === old) continue;
          const data = d.data(), age = Date.now() - Number(data.at);
          const known = heard.get(d.id);
          if (!known) heard.set(d.id, { at: data.at, since: age < 60000 ? performance.now() : -Infinity });
          else if (known.at !== data.at) heard.set(d.id, { at: data.at, since: performance.now() });
          if (!known && age > 600000) deleteDoc(d.ref).catch(() => {}); // left behind by a closed page
          others.push({ ...data, id: d.id });
        }
        show();
      }, () => { if (!over) onDenied(); });
      const beat = setInterval(() => { write(); show(); }, 25000);
      const hidden = () => { if (document.hidden) forget(); else write(); };
      document.addEventListener("visibilitychange", hidden);
      addEventListener("pagehide", forget);
      return () => {
        over = true;
        clearInterval(beat);
        stopListening();
        document.removeEventListener("visibilitychange", hidden);
        removeEventListener("pagehide", forget);
        forget();
      };
    },
  };
}
