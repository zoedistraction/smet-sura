import { doc, getDocFromServer, onSnapshot, runTransaction, setDoc } from 'firebase/firestore';

export function playlistAccess(app, db, id) {
  const config = doc(db, 'busMusic', id, 'access', 'config');
  let authModule;
  let signingIn;

  async function passRef(createSession = false) {
    authModule ??= import('firebase/auth')
      .then(async ({ initializeAuth, browserSessionPersistence, signInAnonymously }) => {
        const auth = initializeAuth(app, { persistence: browserSessionPersistence });
        await auth.authStateReady();
        return { auth, signInAnonymously };
      })
      .catch(error => {
        authModule = null;
        throw error;
      });
    const { auth, signInAnonymously } = await authModule;
    if (!auth.currentUser && createSession) {
      signingIn ??= signInAnonymously(auth).finally(() => { signingIn = null; });
      await signingIn;
    }
    return auth.currentUser ? doc(db, 'busMusic', id, 'passes', auth.currentUser.uid) : null;
  }

  return {
    watch(update, onError) {
      return onSnapshot(config, { includeMetadataChanges: true }, snapshot => {
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) {
          update(snapshot.data() ?? { locked: false, epoch: 0 });
        }
      }, onError);
    },
    async restore() {
      const ref = await passRef();
      return ref ? (await getDocFromServer(ref)).data() : null;
    },
    async unlock(pin, epoch) {
      const ref = await passRef(true);
      const pass = { pin, epoch };
      await setDoc(ref, pass);
      return pass;
    },
    async changeLock(pass, locked) {
      const ref = await passRef();
      return runTransaction(db, async tx => {
        const existing = (await tx.get(config)).data();
        if (existing?.epoch !== pass.epoch || existing.locked === locked) {
          throw new Error('The playlist lock changed');
        }
        const next = { locked, epoch: existing.epoch + 1 };
        tx.update(config, next);
        tx.set(ref, { pin: pass.pin, epoch: next.epoch });
        return next;
      });
    }
  };
}
