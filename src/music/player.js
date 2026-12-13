let apiPromise;
function loadAPI() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const previous = window.onYouTubeIframeAPIReady;
    const timeout = setTimeout(fail, 12000);
    function fail() {
      clearTimeout(timeout);
      script.remove();
      window.onYouTubeIframeAPIReady = previous;
      reject(new Error('โหลดตัวเล่น YouTube ไม่สำเร็จ'));
    }
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout);
      window.onYouTubeIframeAPIReady = previous;
      resolve(window.YT);
    };
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = fail;
    document.head.append(script);
  }).catch(error => { apiPromise = null; throw error; });
  return apiPromise;
}

export function createPlayer(surface, callbacks) {
  let wanted = null;
  let active = null;
  let started = false;
  let instance;
  let api;
  let ready = false;
  let load;
  let auto = false;

  function sync() {
    if (!ready) return;
    if (!wanted) {
      if (active) instance.stopVideo();
      active = null;
      started = false;
      return;
    }
    if (active === wanted.id) return;
    active = wanted.id;
    started = false;
    if (auto) instance.loadVideoById(wanted.video);
    else instance.cueVideoById(wanted.video);
  }

  function prepare() {
    if (load) return;
    load = loadAPI().then(yt => {
      api = yt;
      if (!wanted) { load = null; return; }
      const frame = document.createElement('iframe');
      frame.title = 'เครื่องเล่นวิดีโอ YouTube';
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.src = 'https://www.youtube.com/embed/' + wanted.video + '?' + new URLSearchParams({
        enablejsapi: '1', origin: location.origin, playsinline: '1'
      });
      surface.replaceChildren(frame);
      const timeout = setTimeout(() => {
        if (ready) return;
        instance?.destroy();
        surface.replaceChildren();
        load = null;
        callbacks.setupError('ตัวเล่น YouTube ไม่ตอบสนอง กดเล่นเพื่อลองอีกครั้ง');
      }, 12000);
      instance = new yt.Player(frame, {
        events: {
          onReady(event) {
            clearTimeout(timeout);
            instance = event.target;
            ready = true;
            callbacks.ready();
            sync();
          },
          onAutoplayBlocked() { callbacks.blocked(); },
          onError() {
            if (wanted && (active === wanted.id || !ready)) callbacks.videoError(wanted.id);
          },
          onStateChange(event) {
            if (!wanted || active !== wanted.id) return;
            if (event.data === api.PlayerState.ENDED && started) {
              started = false;
              callbacks.ended(active);
            }
            if (event.data === api.PlayerState.PLAYING) {
              started = true;
              callbacks.playing();
            }
            if (event.data === api.PlayerState.PAUSED) callbacks.paused();
          }
        }
      });
    }).catch(error => { load = null; callbacks.setupError(error.message); });
  }

  return {
    show(song, autoplay) {
      wanted = song;
      auto = autoplay;
      if (wanted && !ready) prepare();
      sync();
    },
    toggle() {
      auto = true;
      if (!ready) { prepare(); return; }
      if (instance.getPlayerState() === api.PlayerState.PLAYING) instance.pauseVideo();
      else instance.playVideo();
    }
  };
}
