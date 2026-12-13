export function parseVideoId(text) {
  try {
    const input = text.trim();
    const url = new URL(/^(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(input) ? 'https://' + input : input);
    if (!['https:', 'http:'].includes(url.protocol)) return null;
    const [, route, segment] = url.pathname.split('/');
    const isYouTube = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(url.hostname);
    const id = url.hostname === 'youtu.be' ? route :
      isYouTube && route === 'watch' ? url.searchParams.get('v') :
      isYouTube && ['shorts', 'live', 'embed'].includes(route) ? segment : null;
    return validVideoId(id) ? id : null;
  } catch { return null; }
}
export function validVideoId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(id);
}
export const watchUrl = id => 'https://www.youtube.com/watch?v=' + id;
export const thumbnail = id => 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg';

async function youtube(resource, query, key) {
  const params = new URLSearchParams({ ...query, key });
  const res = await fetch('https://www.googleapis.com/youtube/v3/' + resource + '?' + params, {
    signal: AbortSignal.timeout(7000)
  });
  if (!res.ok) throw new Error('YouTube lookup failed');
  return (await res.json()).items;
}
function decodeTitle(text) {
  const view = new DOMParser().parseFromString(text, 'text/html');
  return view.body.textContent || text;
}
export async function searchVideos(query, key) {
  const items = await youtube('search', {
    part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: '6', q: query, relevanceLanguage: 'th'
  }, key);
  return items.filter(item => validVideoId(item.id?.videoId)).map(item => ({
    video: item.id.videoId,
    title: decodeTitle(item.snippet.title)
  }));
}
export async function describeVideo(video, key) {
  const fallback = { video, title: 'วิดีโอ YouTube · ' + video };
  if (!key) return fallback;
  try {
    const [item] = await youtube('videos', { part: 'snippet,status', id: video }, key);
    if (!item || item.status.privacyStatus === 'private' || !item.status.embeddable) return null;
    return { video, title: item.snippet.title };
  } catch { return fallback; }
}
