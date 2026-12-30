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
