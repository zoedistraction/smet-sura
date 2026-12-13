const el = id => document.getElementById(id);

function notice(id, message = '') {
  el(id).textContent = message;
  el(id).hidden = !message;
}

export function bindPlaylistAccess(access, player, setAvailable, connectionError) {
  let config;
  let pass;
  let replacingPass;
  let askToEnable = false;
  let busy = false;
  let restoring = false;
  let triedRestore = false;
  let available = false;

  const currentPass = () => [pass, replacingPass].find(entry => entry && entry.epoch === config?.epoch);

  function refresh() {
    const approved = currentPass();
    const locked = config?.locked ?? false;
    const allowed = Boolean(config && (!locked || approved));
    const prompt = askToEnable || (locked && !approved && !restoring);
    el('pinPrompt').hidden = !prompt;
    el('pinTitle').textContent = askToEnable ? 'กรอก PIN เพื่อเปิดล็อก' : 'รายการเล่นนี้ล็อกอยู่';
    el('submitPin').textContent = askToEnable ? 'เปิดล็อก' : 'เข้ารายการเล่น';
    el('cancelPin').hidden = !askToEnable;
    el('accessPin').disabled = busy;
    el('submitPin').disabled = busy;
    el('cancelPin').disabled = busy;
    el('toggleLock').textContent = locked ? 'ปิดล็อก' : 'เปิดล็อก';
    el('toggleLock').disabled = !config || busy || askToEnable;
    el('playerPin').hidden = !player || !locked || !approved;
    el('playerPinValue').textContent = player && locked ? approved?.pin ?? '' : '';
    el('playlistContent').hidden = !allowed;
    el('requestPanel').hidden = player || !allowed;
    if (allowed !== available) {
      available = allowed;
      setAvailable(allowed);
    }
    if (locked && !approved) {
      el('connection').dataset.ready = 'false';
      el('connection').textContent = restoring ? 'กำลังตรวจสอบ PIN' : 'ล็อกด้วย PIN';
    }
  }

  async function restorePass() {
    triedRestore = true;
    restoring = true;
    refresh();
    try {
      const previous = await access.restore();
      if (previous?.epoch === config?.epoch) pass = previous;
    } catch {
      notice('pinNotice', 'ไม่สามารถกู้คืนเซสชันได้ กรุณากรอก PIN');
    } finally {
      restoring = false;
      refresh();
    }
  }

  async function changeLock(locked) {
    const approved = currentPass();
    replacingPass = { pin: approved.pin, epoch: approved.epoch + 1 };
    try {
      const next = await access.changeLock(approved, locked);
      if (config.epoch <= next.epoch) config = next;
      pass = replacingPass;
      askToEnable = false;
    } finally {
      replacingPass = null;
    }
  }

  async function perform(target, action, failure) {
    if (busy) return;
    busy = true;
    notice(target);
    refresh();
    try {
      await action();
    } catch (error) {
      notice(target, error.code === 'permission-denied' && target === 'pinNotice'
        ? 'PIN ไม่ถูกต้อง หรือสถานะล็อกเปลี่ยนไป กรุณาลองใหม่'
        : failure);
    } finally {
      busy = false;
      refresh();
    }
  }

  el('pinForm').onsubmit = event => {
    event.preventDefault();
    const pin = el('accessPin').value;
    if (!config || !/^[0-9]{3}$/.test(pin)) return;
    void perform('pinNotice', async () => {
      const epoch = config.epoch;
      pass = await access.unlock(pin, epoch);
      if (config.epoch !== epoch) throw new Error('The playlist lock changed');
      if (askToEnable && !config.locked) await changeLock(true);
      el('pinForm').reset();
    }, 'ไม่สามารถตรวจสอบ PIN ได้ กรุณาลองใหม่');
  };
  el('cancelPin').onclick = () => {
    askToEnable = false;
    el('pinForm').reset();
    notice('pinNotice');
    refresh();
  };

  if (player) {
    el('toggleLock').onclick = () => {
      if (!config || busy) return;
      if (currentPass()) {
        void perform('lockNotice', () => changeLock(!config.locked), 'ไม่สามารถเปลี่ยนสถานะล็อกได้ กรุณาลองใหม่');
      } else if (!config.locked) {
        askToEnable = true;
        notice('pinNotice');
        refresh();
        el('accessPin').focus();
      }
    };
  }

  access.watch(next => {
    if (config && next.epoch < config.epoch) return;
    config = next;
    if (next.locked) askToEnable = false;
    if (next.locked && !currentPass() && !triedRestore && !busy) void restorePass();
    else refresh();
  }, connectionError);
}
