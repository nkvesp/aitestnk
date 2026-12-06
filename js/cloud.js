// Необов'язкова хмарна синхронізація (Firebase). Вимкнена, поки firebaseConfig містить REPLACE.
// БЕЗПЕКА: без Authentication і правил Firestore будь-хто міг би перезаписати чужий профіль.
// Тому використовується анонімна автентифікація + правила з README (власник = uid, що створив документ).
import { sanitizeUser, calculateLevel } from "./userLogic.js";

const firebaseConfig = {
  apiKey: "REPLACE_WITH_YOUR_API_KEY",
  authDomain: "REPLACE.firebaseapp.com",
  projectId: "REPLACE",
  storageBucket: "REPLACE.appspot.com",
  messagingSenderId: "REPLACE",
  appId: "REPLACE",
};
const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";

export const isCloudEnabled = () => !String(firebaseConfig.apiKey || "").startsWith("REPLACE");

let cached = null;
async function getCloud() {
  if (!isCloudEnabled()) throw new Error("Хмара не налаштована — заповніть firebaseConfig у js/cloud.js");
  if (cached) return cached;
  const [{ initializeApp }, fs, auth] = await Promise.all([
    import(/* @vite-ignore */ SDK + "firebase-app.js"),
    import(/* @vite-ignore */ SDK + "firebase-firestore.js"),
    import(/* @vite-ignore */ SDK + "firebase-auth.js"),
  ]);
  const app = initializeApp(firebaseConfig);
  const a = auth.getAuth(app);
  if (!a.currentUser) await auth.signInAnonymously(a);
  cached = { db: fs.getFirestore(app), fs, uid: a.currentUser.uid };
  return cached;
}

const docId = (name) => encodeURIComponent(String(name).trim().toLowerCase());

export async function pushToCloud(user) {
  const clean = sanitizeUser(user);
  if (!clean) throw new Error("Немає коректного профілю для синхронізації");
  const { db, fs, uid } = await getCloud();
  await fs.setDoc(fs.doc(db, "users", docId(clean.name)), { ...clean, uid, level: calculateLevel(clean.xp).level, syncedAt: new Date().toISOString() });
  return { ok: true };
}

export async function pullFromCloud(name) {
  const { db, fs } = await getCloud();
  const snap = await fs.getDoc(fs.doc(db, "users", docId(name)));
  return snap.exists() ? sanitizeUser(snap.data()) : null; // дані з мережі НЕ довіряємо
}

export async function fetchGlobalLeaderboard(limitN = 20) {
  const { db, fs } = await getCloud();
  const snap = await fs.getDocs(fs.query(fs.collection(db, "users"), fs.orderBy("xp", "desc"), fs.limit(limitN)));
  return snap.docs.map((d) => sanitizeUser(d.data())).filter(Boolean).map((u) => ({
    name: u.name, avatar: u.avatar, xp: u.xp, level: calculateLevel(u.xp).level, testsPlayed: u.history.length,
    bestScore: u.history.length ? Math.max(...u.history.map((h) => h.percentage)) : 0, streak: u.streak.count,
  }));
}
