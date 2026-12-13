import { initializeApp } from 'firebase/app';
import { playlistAccess } from './access.js';
import {
  collection, doc, getFirestore, limit, onSnapshot, orderBy, query,
  runTransaction, serverTimestamp, setDoc
} from 'firebase/firestore';

const queueLimit = 100;

function priorityIds(data) {
  return (data?.priority ?? []).filter(id => typeof id === 'string' && /^[A-Za-z0-9]{20}$/.test(id));
}

export async function connect(playlistId) {
  const response = await fetch('/__/firebase/init.json');
  if (!response.ok) throw new Error('โหลด Firebase ไม่สำเร็จ');
  const app = initializeApp(await response.json(), 'bus-music');
  const db = getFirestore(app);
  return { music: musicStore(db, playlistId), access: playlistAccess(app, db, playlistId) };
}

export function musicStore(db, playlistId = 'main') {
  const playlist = doc(db, 'busMusic', playlistId);
  const items = collection(playlist, 'queue');
  let current = null;
  let priority = [];
  let queue = [];
  let playReady = false;
  let queueReady = false;
  const ready = () => playReady && queueReady;

  return {
    subscribe(update, onError) {
      const emit = () => {
        const positions = new Map(priority.map((id, index) => [id, index]));
        const ordered = queue.filter(item => item.id !== current?.id).sort((a, b) =>
          (positions.get(a.id) ?? queueLimit) - (positions.get(b.id) ?? queueLimit)
        );
        update({ current, queue: ordered, ready: ready() });
      };
      const stopPlay = onSnapshot(playlist, { includeMetadataChanges: true }, snapshot => {
        const data = snapshot.data();
        current = data?.current ?? null;
        priority = priorityIds(data);
        playReady = !snapshot.metadata.fromCache;
        emit();
      }, onError);
      const stopQueue = onSnapshot(query(items, orderBy('addedAt'), limit(queueLimit)), { includeMetadataChanges: true }, snapshot => {
        queue = snapshot.docs.map(item => ({ ...item.data(), id: item.id }));
        queueReady = !snapshot.metadata.fromCache;
        emit();
      }, onError);
      return () => { stopPlay(); stopQueue(); };
    },
    add({ video, title }) {
      return setDoc(doc(items), { video, title: title.trim().slice(0, 180), addedAt: serverTimestamp() });
    },
    move(id, referenceId = null, after = false) {
      if (id === referenceId) return Promise.resolve(true);
      return runTransaction(db, async tx => {
        const data = (await tx.get(playlist)).data();
        if (!(await tx.get(doc(items, id))).exists()) return false;
        if (referenceId && !(await tx.get(doc(items, referenceId))).exists()) return false;

        const visible = new Set(queue.map(item => item.id));
        if (referenceId) visible.add(referenceId);
        const priority = priorityIds(data).filter(other => visible.has(other));
        const order = [...new Set([...priority, ...visible])]
          .filter(other => other !== id && other !== data?.current?.id);
        const position = referenceId ? order.indexOf(referenceId) + Number(after) : 0;
        order.splice(position, 0, id);
        tx.set(playlist, { current: data?.current ?? null, priority: order.slice(0, queueLimit) }, { merge: true });
        return true;
      });
    },
    remove(id) {
      return runTransaction(db, async tx => {
        const data = (await tx.get(playlist)).data();
        const item = doc(items, id);
        if (!(await tx.get(item)).exists()) return false;
        const order = priorityIds(data);
        if (order.includes(id)) tx.update(playlist, { priority: order.filter(other => other !== id) });
        tx.delete(item);
        return true;
      });
    },
    advance(expected, pendingIds, selectedId) {
      return runTransaction(db, async tx => {
        const data = (await tx.get(playlist)).data();
        const actual = data?.current ?? null;
        if ((actual?.id ?? null) !== expected) return false;
        const order = priorityIds(data);
        const candidates = selectedId ? [selectedId] : new Set([...order, ...pendingIds]);
        const missing = new Set();
        for (const id of candidates) {
          const item = doc(items, id);
          const next = (await tx.get(item)).data();
          if (!next) {
            missing.add(id);
            continue;
          }
          tx.set(playlist, {
            current: { id, video: next.video, title: next.title },
            priority: order.filter(other => other !== id && !missing.has(other))
          }, { merge: true });
          tx.delete(item);
          return true;
        }
        if (selectedId || !actual) return false;
        tx.set(playlist, { current: null, priority: [] }, { merge: true });
        return true;
      });
    }
  };
}
