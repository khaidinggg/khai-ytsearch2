const express = require('express');
const axios = require('axios');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const YT_API_KEY = 'AIzaSyAnNC0yY2Lb9emVNIuRa-Ed3hkCcSSoCQ4';
const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

app.use(express.static(path.join(__dirname, 'public')));

// ── Thumbnail proxy ──────────────────────────────────────────────────────────
app.get('/thumb', async (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).send('Missing url');

  // Only allow YouTube image hostnames
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return res.status(400).send('Invalid url');
  }

  const allowed = ['i.ytimg.com', 'i1.ytimg.com', 'i2.ytimg.com', 'i3.ytimg.com', 'img.youtube.com'];
  if (!allowed.includes(parsed.hostname)) {
    return res.status(403).send('Forbidden host');
  }

  try {
    const response = await axios.get(url, { responseType: 'stream', timeout: 8000 });
    res.set('Content-Type', response.headers['content-type'] || 'image/jpeg');
    res.set('Cache-Control', 'public, max-age=86400');
    response.data.pipe(res);
  } catch {
    res.status(502).send('Failed to fetch thumbnail');
  }
});

// ── YouTube search ───────────────────────────────────────────────────────────
app.get('/api/search', async (req, res) => {
  const { q, pageToken } = req.query;
  if (!q || !q.trim()) return res.status(400).json({ error: 'Missing query' });

  try {
    // 1. Search – get video IDs + snippet
    const searchParams = {
      part: 'snippet',
      q: q.trim(),
      type: 'video',
      maxResults: 50,
      key: YT_API_KEY,
    };
    if (pageToken) searchParams.pageToken = pageToken;

    const searchRes = await axios.get(`${YT_API_BASE}/search`, { params: searchParams });
    const items = searchRes.data.items || [];
    const nextPageToken = searchRes.data.nextPageToken || null;

    if (items.length === 0) {
      return res.json({ videos: [], nextPageToken: null });
    }

    // 2. Fetch snippet, contentDetails + statistics for better thumbs, duration & views
    const ids = items.map(i => i.id.videoId).join(',');
    const videoRes = await axios.get(`${YT_API_BASE}/videos`, {
      params: { part: 'snippet,contentDetails,statistics', id: ids, key: YT_API_KEY },
    });

    const detailMap = {};
    (videoRes.data.items || []).forEach(v => {
      detailMap[v.id] = {
        snippet: v.snippet,
        duration: v.contentDetails?.duration || null,
        viewCount: v.statistics?.viewCount || null,
      };
    });

    // 3. Merge and format
    const videos = items.map(item => {
      const vid = item.id.videoId;
      const details = detailMap[vid] || {};
      const snippet = details.snippet || item.snippet; // Fallback to search snippet if video details fail
      
      const thumb =
        snippet.thumbnails?.maxres?.url ||
        snippet.thumbnails?.high?.url ||
        snippet.thumbnails?.medium?.url ||
        snippet.thumbnails?.default?.url || '';

      return {
        id: vid,
        title: snippet.title,
        channelTitle: snippet.channelTitle,
        publishedAt: snippet.publishedAt,
        description: snippet.description,
        thumbnail: thumb,
        duration: details.duration || null,
        viewCount: details.viewCount ? parseInt(details.viewCount, 10) : null,
      };
    });

    res.json({ videos, nextPageToken });
  } catch (err) {
    console.error('[search error]', err?.response?.data || err.message);
    res.status(500).json({ error: 'YouTube API error', detail: err?.response?.data?.error?.message || err.message });
  }
});

app.listen(PORT, () => console.log(`YT Search running → http://localhost:${PORT}`));
