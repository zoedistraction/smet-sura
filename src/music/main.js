import { connect } from './store.js';
import { bindPlaylistAccess } from './access-ui.js';
import { createPlayer } from './player.js';
import { describeVideo, parseVideoId, searchVideos, thumbnail, watchUrl } from './youtube.js';
import shareQR from './share-qr.webp';
import shareQR2 from './share-qr-2.webp';
import shareQR3 from './share-qr-3.webp';
import './style.css';

const el = id => document.getElementById(id);
const playlists = {
  music: { id: 'main', number: 1, requestPath: '/music/', playerPath: '/music/player', image: shareQR },
  music2: { id: 'second', number: 2, requestPath: '/music2', playerPath: '/music2/player2', image: shareQR2 },
  music3: { id: 'third', number: 3, requestPath: '/music3', playerPath: '/music3/player3', image: shareQR3 }
};
const section = location.pathname.split('/')[1];
const playlist = Object.hasOwn(playlists, section) ? playlists[section] : playlists.music;
const { requestPath, image } = playlist;
const drive = location.pathname.replace(/\/$/, '') === playlist.playerPath;
const searchKey = import.meta.env.VITE_BUS_YOUTUBE_KEY;
let bus;
let state = { current: null, queue: [], ready: false };
let enabled = false;
let advancing = false;
let editingQueue = false;
let showing;
let queueRendered;
let playing = false;
let searching = false;
let saving = false;
let player;
let draggedRow;
let dropRow;
let stopQueue;

function status(id, message = '') {
  const target = el(id);
  target.textContent = message;
  target.hidden = !message;
}

function song(item) {
  const wrapper = document.createElement('div');
  wrapper.className = 'song';
  const cover = document.createElement('img');
  cover.src = thumbnail(item.video);
  cover.alt = '';
  const title = document.createElement('a');
  title.href = watchUrl(item.video);
  title.textContent = item.title;
  title.target = '_blank';
  title.rel = 'noopener';
  wrapper.append(cover, title);
  return wrapper;
}

function setControls() {
  const hasVideo = Boolean(state.current);
  const busy = advancing || editingQueue;
  el('play').textContent = playing ? 'พัก' : hasVideo ? 'เล่น' : 'เริ่มเล่น';
  el('play').disabled = !hasVideo && (!state.ready || !state.queue.length || busy);
  el('skip').disabled = !state.ready || !hasVideo || busy;
  for (const button of el('queue').querySelectorAll('button')) {
    button.disabled = !state.ready || busy || button.dataset.boundary === 'true';
  }
  el('stageHint').textContent = state.queue.length ? 'เลือกเริ่มเล่นเพื่อเปิดวิดีโอ' : 'ยังไม่มีวิดีโอในรายการเล่น';
  el('playbackStatus').textContent = hasVideo && playing ? 'กำลังเล่น' : '';
}

function refreshForm() {
  el('search').textContent = parseVideoId(el('query').value) ? 'เพิ่มในรายการ' : 'ค้นหา';
  el('search').disabled = !state.ready || searching || saving;
  for (const button of el('results').querySelectorAll('button')) button.disabled = saving || !state.ready;
}

function clearDrop() {
  dropRow?.removeAttribute('data-drop');
  dropRow = null;
}

function endQueueDrag() {
  draggedRow?.removeAttribute('data-dragging');
  draggedRow = null;
  clearDrop();
}

function dropAfter(event, row) {
  const bounds = row.getBoundingClientRect();
  return event.clientY >= bounds.top + bounds.height / 2;
}

function addDragHandle(row, entry, id) {
  const handle = document.createElement('span');
  handle.className = 'queue-handle';
  handle.textContent = '⠿';
  handle.draggable = true;
  handle.title = 'ลากเพื่อจัดลำดับ';
  handle.setAttribute('aria-hidden', 'true');
  row.dataset.queueId = id;
  entry.prepend(handle);

  handle.ondragstart = event => {
    if (!state.ready || advancing || editingQueue) {
      event.preventDefault();
      return;
    }
    draggedRow = row;
    row.dataset.dragging = 'true';
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', id);
  };
  handle.ondragend = endQueueDrag;
  row.ondragover = event => {
    if (!draggedRow || row === draggedRow) {
      clearDrop();
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dropRow !== row) clearDrop();
    dropRow = row;
    row.dataset.drop = dropAfter(event, row) ? 'after' : 'before';
  };
  row.ondrop = event => {
    if (!draggedRow) return;
    event.preventDefault();
    const source = draggedRow.dataset.queueId;
    const after = dropAfter(event, row);
    endQueueDrag();
    if (source !== id) void editQueue(() => bus.move(source, id, after));
  };
}

function queueRow(item, index) {
  const li = document.createElement('li');
  const entry = document.createElement('div');
  entry.className = 'queue-entry';
  const num = document.createElement('small');
  num.textContent = index + 1;
  entry.append(num, song(item));
  li.append(entry);

  if (drive) {
    if (state.queue.length > 1) addDragHandle(li, entry, item.id);
    const actions = document.createElement('div');
    actions.className = 'queue-actions';
    const button = (text, caption, handler) => {
      const control = document.createElement('button');
      control.type = 'button';
      control.className = 'secondary';
      control.textContent = text;
      control.setAttribute('aria-label', caption + ' ' + item.title);
      control.onclick = handler;
      return control;
    };
    const play = button('เล่นทันที', 'เล่นทันที', () => {
      enabled = true;
      status('playerNotice');
      void advance(state.current?.id ?? null, item.id);
    });
    const move = button('ย้ายขึ้นอันดับแรก', 'ย้ายขึ้นอันดับแรก', () => {
      void editQueue(() => bus.move(item.id));
    });
    move.dataset.boundary = String(index === 0);
    const up = button('ขึ้น', 'เลื่อนขึ้นหนึ่งตำแหน่ง', () => {
      void editQueue(() => bus.move(item.id, state.queue[index - 1].id));
    });
    up.dataset.boundary = String(index === 0);
    const down = button('ลง', 'เลื่อนลงหนึ่งตำแหน่ง', () => {
      void editQueue(() => bus.move(item.id, state.queue[index + 1].id, true));
    });
    down.dataset.boundary = String(index === state.queue.length - 1);
    const remove = button('ลบ', 'ลบออกจากรายการ', () => {
      void editQueue(() => bus.remove(item.id));
    });
    actions.append(play, up, down, move, remove);
    li.append(actions);
  }
  return li;
}

function render(next) {
  state = next;
  el('connection').dataset.ready = next.ready;
  el('connection').textContent = next.ready ? 'เชื่อมต่อแล้ว' : 'กำลังเชื่อมต่อ';
  const key = next.current?.id;
  if (showing !== key) {
    showing = key;
    playing = false;
    el('now').replaceChildren(next.current ? song(next.current) : 'ยังไม่มีวิดีโอกำลังเล่น');
    if (drive) {
      el('placeholder').hidden = !!key;
      if (key) status('playerNotice');
      player.show(next.current, enabled);
    }
  }
  const mark = JSON.stringify(next.queue);
  if (mark !== queueRendered) {
    queueRendered = mark;
    endQueueDrag();
    const entries = next.queue.map(queueRow);
    el('queue').replaceChildren(...entries);
    el('empty').hidden = entries.length > 0;
    el('reorderHint').hidden = !drive || entries.length < 2;
    el('count').textContent = entries.length + ' รายการ';
  }
  refreshForm();
  setControls();
  if (drive && enabled && !key && next.queue.length) void advance(null);
}

async function editQueue(operation) {
  if (advancing || editingQueue || !state.ready) return;
  editingQueue = true;
  status('playerNotice');
  setControls();
  try {
    if (!await operation()) status('playerNotice', 'รายการนี้ถูกนำออกจากรายการเล่นแล้ว');
  } catch {
    status('playerNotice', 'ไม่สามารถแก้ไขรายการเล่นได้ กรุณาลองใหม่');
  } finally {
    editingQueue = false;
    setControls();
  }
}

async function advance(expected, selectedId) {
  if (advancing || !state.ready) return;
  advancing = true;
  setControls();
  try {
    const changed = await bus.advance(expected, state.queue.map(item => item.id), selectedId);
    if (selectedId && !changed) status('playerNotice', 'รายการเล่นมีการเปลี่ยนแปลง กรุณาเลือกวิดีโออีกครั้ง');
  } catch {
    status('playerNotice', 'ไม่สามารถเปลี่ยนวิดีโอได้ กรุณาลองใหม่เมื่อเชื่อมต่อแล้ว');
  } finally {
    advancing = false;
    setControls();
  }
}

function resultCard(item) {
  const row = document.createElement('li');
  const add = document.createElement('button');
  add.type = 'button';
  add.textContent = 'เพิ่ม';
  add.setAttribute('aria-label', 'เพิ่ม ' + item.title + ' ในรายการเล่น');
  add.onclick = () => enqueue(item);
  row.append(song(item), add);
  return row;
}

async function enqueue(item) {
  if (!state.ready || saving) return;
  saving = true;
  refreshForm();
  try {
    const video = item.title ? item : await describeVideo(item.video, searchKey);
    if (!video) {
      status('searchNotice', 'ไม่สามารถเล่นวิดีโอนี้ได้ กรุณาเลือกวิดีโออื่น');
      return;
    }
    await bus.add(video);
    el('query').value = '';
    el('results').replaceChildren();
    status('searchNotice', 'เพิ่มในรายการเล่นแล้ว');
  } catch {
    status('searchNotice', 'ไม่สามารถเพิ่มวิดีโอได้ กรุณาลองใหม่');
  } finally {
    saving = false;
    refreshForm();
  }
}

function linkToSearch(query) {
  const link = document.createElement('a');
  link.href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(query);
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = 'ค้นหาบน YouTube แล้วคัดลอกลิงก์มาวาง';
  el('searchNotice').append(' ', link);
}

document.querySelector('.brand').href = requestPath;
el('playlistLabel').textContent = 'รายการเล่น ' + playlist.number;
document.title = el('playlistLabel').textContent + ' · SMET-SURA';

if (drive) {
  document.body.classList.add('drive');
  el('queue').ondragleave = event => {
    if (!event.currentTarget.contains(event.relatedTarget)) clearDrop();
  };
  for (const id of ['stage', 'invite', 'controls', 'screenHeading']) el(id).hidden = false;
  el('playingHeading').hidden = true;
  el('qr').src = image;
  el('qr').parentElement.style.setProperty('--qr-image', 'url("' + image + '")');
  const join = new URL(requestPath, 'https://smet-sura.online');
  const link = document.querySelector('.join-link');
  link.href = join.href;
  link.textContent = join.host + join.pathname;
  player = createPlayer(el('videoSurface'), {
    ready() { status('playerNotice'); },
    playing() { playing = true; status('playerNotice'); setControls(); },
    paused() { playing = false; setControls(); },
    blocked() { playing = false; status('playerNotice', 'เลือก “เล่น” หรือกดที่วิดีโอเพื่อเริ่มเล่น'); setControls(); },
    setupError(message) { status('playerNotice', message); },
    ended(id) { enabled = true; void advance(id); },
    videoError(id) {
      status('playerNotice', 'ไม่สามารถเล่นวิดีโอนี้ได้ ระบบจะข้ามไปยังรายการถัดไป');
      setTimeout(() => {
        if (state.current?.id === id) { enabled = true; void advance(id); }
      }, 2400);
    }
  });
  el('play').onclick = () => {
    enabled = true;
    status('playerNotice');
    if (state.current) player.toggle();
    else void advance(null);
  };
  el('skip').onclick = () => {
    if (!state.current) return;
    enabled = true;
    status('playerNotice');
    void advance(state.current.id);
  };
} else {
  document.body.classList.add('guest');
  el('query').oninput = refreshForm;
  el('searchForm').onsubmit = async event => {
    event.preventDefault();
    const query = el('query').value.trim();
    if (!query || !state.ready || searching || saving) return;
    const id = parseVideoId(query);
    status('searchNotice');
    el('results').replaceChildren();
    if (id) { await enqueue({ video: id }); return; }
    if (!searchKey) {
      status('searchNotice', 'วางลิงก์ YouTube เพื่อเพิ่มวิดีโอในรายการเล่น');
      linkToSearch(query);
      return;
    }
    searching = true;
    refreshForm();
    try {
      const results = await searchVideos(query, searchKey);
      el('results').replaceChildren(...results.map(resultCard));
      if (!results.length) {
        status('searchNotice', 'ไม่พบวิดีโอที่สามารถเล่นได้');
        linkToSearch(query);
      }
    } catch {
      status('searchNotice', 'ไม่สามารถค้นหาวิดีโอได้');
      linkToSearch(query);
    } finally {
      searching = false;
      refreshForm();
    }
  };
}

refreshForm();
setControls();
function connectionError() {
  el('connection').dataset.ready = 'false';
  el('connection').textContent = 'การเชื่อมต่อขัดข้อง';
  status(drive ? 'playerNotice' : 'searchNotice', 'ไม่สามารถเชื่อมต่อรายการเล่นได้ กรุณาโหลดหน้านี้ใหม่');
}
function setQueueAvailable(allowed) {
  if (allowed) {
    stopQueue = bus.subscribe(render, connectionError);
  } else {
    stopQueue?.();
    stopQueue = null;
    enabled = false;
    render({ current: null, queue: [], ready: false });
  }
}
try {
  const { music, access } = await connect(playlist.id);
  bus = music;
  bindPlaylistAccess(access, drive, setQueueAvailable, connectionError);
} catch { connectionError(); }
