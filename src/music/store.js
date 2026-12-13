import { initializeApp } from 'firebase/app';
import {
  collection, doc, getFirestore, limit, onSnapshot, orderBy, query,
  runTransaction, serverTimestamp, setDoc
} from 'firebase/firestore';

export async function connect() {
  const response = await fetch('/__/firebase/init.json');
  if (!response.ok) throw new Error('โหลด Firebase ไม่สำเร็จ');
  return musicStore(getFirestore(initializeApp(await response.json(), 'bus-music')));
}

export function musicStore(db) {
  const playlist = doc(db, 'busMusic', 'main');
  const items = collection(playlist, 'queue');
  let current = null;
  let queue = [];
  let playReady = false;
  let queueReady = false;
  const ready = () => playReady && queueReady;

  return {
    subscribe(update, onError) {
      const emit = () => update({ current, queue, ready: ready() });
      const stopPlay = onSnapshot(playlist, { includeMetadataChanges: true }, snapshot => {
        current = snapshot.data()?.current ?? null;
        playReady = !snapshot.metadata.fromCache;
        emit();
      }, onError);
      const stopQueue = onSnapshot(query(items, orderBy('addedAt'), limit(100)), { includeMetadataChanges: true }, snapshot => {
        queue = snapshot.docs.map(item => ({ ...item.data(), id: item.id }));
        queueReady = !snapshot.metadata.fromCache;
        emit();
      }, onError);
      return () => { stopPlay(); stopQueue(); };
    },
    add({ video, title }) {
      return setDoc(doc(items), { video, title: title.trim().slice(0, 180), addedAt: serverTimestamp() });
    },
    advance(expected, first) {
      const nextRef = first ? doc(items, first.id) : null;
      return runTransaction(db, async tx => {
        const actual = (await tx.get(playlist)).data()?.current ?? null;
        if ((actual?.id ?? null) !== expected) return false;
        const next = nextRef ? (await tx.get(nextRef)).data() : null;
        if (nextRef && !next) return false;
        if (!actual && !next) return false;
        const playing = next ? { id: first.id, video: next.video, title: next.title } : null;
        tx.set(playlist, { current: playing });
        if (next) tx.delete(nextRef);
        return true;
      });
    }
  };
}
