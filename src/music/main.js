import { connect } from './store.js';
import { createPlayer } from './player.js';
import { describeVideo, parseVideoId, searchVideos, thumbnail, watchUrl } from './youtube.js';
import shareQR from './share-qr.webp';
import './style.css';

const el = id => document.getElementById(id);
const drive = /^\/music\/player\/?$/.test(location.pathname);
const searchKey = import.meta.env.VITE_BUS_YOUTUBE_KEY;
let bus;
let state = { current: null, queue: [], ready: false };
let enabled = false;
let advancing = false;
let showing;
let queueRendered;
let playing = false;
let searching = false;
let saving = false;
let player;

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
  el('play').textContent = playing ? 'พัก' : hasVideo ? 'เล่น' : 'เริ่มเล่น';
  el('play').disabled = !hasVideo && (!state.ready || !state.queue.length || advancing);
  el('skip').disabled = !state.ready || !hasVideo || advancing;
  el('stageHint').textContent = state.queue.length ? 'เลือกเริ่มเล่นเพื่อเปิดวิดีโอ' : 'ยังไม่มีวิดีโอในรายการเล่น';
  el('playbackStatus').textContent = hasVideo && playing ? 'กำลังเล่น' : '';
}

function refreshForm() {
  el('search').textContent = parseVideoId(el('query').value) ? 'เพิ่มในรายการ' : 'ค้นหา';
  el('search').disabled = !state.ready || searching || saving;
  for (const button of el('results').querySelectorAll('button')) button.disabled = saving || !state.ready;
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
    const entries = next.queue.map((item, index) => {
      const li = document.createElement('li');
      const num = document.createElement('small');
      num.textContent = index + 1;
      li.append(num, song(item));
      return li;
    });
    el('queue').replaceChildren(...entries);
    el('empty').hidden = entries.length > 0;
    el('count').textContent = entries.length + ' รายการ';
  }
  refreshForm();
  setControls();
  if (drive && enabled && !key && next.queue.length) void advance(null);
}

async function advance(expected) {
  if (advancing || !state.ready) return;
  advancing = true;
  setControls();
  try {
    await bus.advance(expected, state.queue[0]);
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

if (drive) {
  document.body.classList.add('drive');
  for (const id of ['stage', 'invite', 'controls', 'screenHeading']) el(id).hidden = false;
  el('playingHeading').hidden = true;
  el('qr').src = shareQR;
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
  el('requestPanel').hidden = false;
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
try {
  bus = await connect();
  bus.subscribe(render, connectionError);
} catch { connectionError(); }
