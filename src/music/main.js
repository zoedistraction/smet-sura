import QRCodeStyling from 'qr-code-styling';
import { connect } from './store.js';
import { createPlayer } from './player.js';
import { describeVideo, parseVideoId, searchVideos, thumbnail, watchUrl } from './youtube.js';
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
  el('stageHint').textContent = state.queue.length ? 'กดเริ่มเล่นเมื่อพร้อม' : 'รอเพื่อนเพิ่มเพลงหรือคลิป';
  el('playbackStatus').textContent = hasVideo && playing ? 'กำลังเล่น' : '';
}

function refreshForm() {
  el('search').textContent = parseVideoId(el('query').value) ? 'เพิ่มเข้าคิว' : 'ค้นหา';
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
    status('playerNotice', 'เปลี่ยนคลิปไม่สำเร็จ ลองกดอีกครั้งเมื่อเชื่อมต่อแล้ว');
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
  add.setAttribute('aria-label', 'เพิ่ม ' + item.title + ' เข้าคิว');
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
      status('searchNotice', 'คลิปนี้เปิดบนจอรถไม่ได้ ลองเลือกคลิปอื่น');
      return;
    }
    await bus.add(video);
    el('query').value = '';
    el('results').replaceChildren();
    status('searchNotice', 'เพิ่มเข้าคิวแล้ว');
  } catch {
    status('searchNotice', 'เพิ่มไม่สำเร็จ ลองอีกครั้ง');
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
  link.textContent = 'ค้นบน YouTube แล้วนำลิงก์มาวาง';
  el('searchNotice').append(' ', link);
}

if (drive) {
  document.body.classList.add('drive');
  for (const id of ['stage', 'invite', 'controls', 'screenHeading']) el(id).hidden = false;
  el('playingHeading').hidden = true;
  const join = new URL('/music/', location.origin);
  el('joinLink').href = join.href;
  el('joinLink').textContent = join.host + join.pathname;
  const qr = new QRCodeStyling({
    width: 260, height: 260, margin: 15, type: 'svg', data: join.href,
    dotsOptions: { color: '#0c1220' }, backgroundOptions: { color: '#fff' },
    qrOptions: { errorCorrectionLevel: 'M' }
  });
  qr.append(el('qr'));
  player = createPlayer(el('videoSurface'), {
    ready() { status('playerNotice'); },
    playing() { playing = true; status('playerNotice'); setControls(); },
    paused() { playing = false; setControls(); },
    blocked() { playing = false; status('playerNotice', 'กด “เล่น” หรือกดบนวิดีโอเพื่อเปิดเพลง'); setControls(); },
    setupError(message) { status('playerNotice', message); },
    ended(id) { enabled = true; void advance(id); },
    videoError(id) {
      status('playerNotice', 'YouTube เปิดคลิปนี้ไม่ได้ กำลังข้ามไปคลิปถัดไป');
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
      status('searchNotice', 'ใช้ลิงก์ YouTube เพื่อเพิ่มเข้าคิว');
      linkToSearch(query);
      return;
    }
    searching = true;
    refreshForm();
    try {
      const results = await searchVideos(query, searchKey);
      el('results').replaceChildren(...results.map(resultCard));
      if (!results.length) {
        status('searchNotice', 'ไม่เจอคลิปที่เปิดบนจอได้');
        linkToSearch(query);
      }
    } catch {
      status('searchNotice', 'ค้นในเว็บไม่สำเร็จ');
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
  el('connection').textContent = 'เชื่อมต่อคิวไม่ได้';
  status(drive ? 'playerNotice' : 'searchNotice', 'เชื่อมต่อคิวไม่ได้ ลองเปิดหน้านี้ใหม่');
}
try {
  bus = await connect();
  bus.subscribe(render, connectionError);
} catch { connectionError(); }
