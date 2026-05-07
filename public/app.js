/* ── State ──────────────────────────────────────────────────────────────────── */
const state = {
  query: '',
  nextPageToken: null,
  loading: false,
  exhausted: false,
};

/* ── DOM refs ───────────────────────────────────────────────────────────────── */
const searchForm    = document.getElementById('search-form');
const searchInput   = document.getElementById('search-input');
const resultsGrid   = document.getElementById('results-grid');
const resultsMeta   = document.getElementById('results-meta');
const loadingEl     = document.getElementById('loading');
const errorBox      = document.getElementById('error-box');
const endMsg        = document.getElementById('end-msg');
const landingEl     = document.getElementById('landing');
const sentinel      = document.getElementById('scroll-sentinel');
const copyToast     = document.getElementById('copy-toast');
const scrollToTopBtn = document.getElementById('scroll-to-top');

/* ── Helpers ────────────────────────────────────────────────────────────────── */

/** Parse ISO 8601 duration (PT1H2M3S) → "1:02:03" */
function parseDuration(iso) {
  if (!iso) return null;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return null;
  const h = parseInt(m[1] || 0, 10);
  const min = parseInt(m[2] || 0, 10);
  const s = parseInt(m[3] || 0, 10);
  if (h > 0) return `${h}:${String(min).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  return `${min}:${String(s).padStart(2,'0')}`;
}

/** Format view count → "1.2M views" */
function formatViews(n) {
  if (n === null || n === undefined) return null;
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B views';
  if (n >= 1_000_000)     return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M views';
  if (n >= 1_000)         return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'K views';
  return `${n} views`;
}

/** Format publish date → relative or absolute */
function formatDate(iso) {
  if (!iso) return null;
  const date = new Date(iso);
  const now  = new Date();
  const diff = Math.floor((now - date) / 1000); // seconds

  if (diff < 60)       return 'Just now';
  if (diff < 3600)     return `${Math.floor(diff/60)}m ago`;
  if (diff < 86400)    return `${Math.floor(diff/3600)}h ago`;
  if (diff < 2592000)  return `${Math.floor(diff/86400)}d ago`;
  if (diff < 31536000) return `${Math.floor(diff/2592000)}mo ago`;
  return `${Math.floor(diff/31536000)}y ago`;
}

/** Build a proxied thumbnail URL */
function thumbProxy(url) {
  if (!url) return '';
  return `/thumb?url=${encodeURIComponent(url)}`;
}

/** Escape HTML */
function esc(str) {
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}

/** Show toast notification */
let toastTimer;
function showToast(msg) {
  copyToast.textContent = msg;
  copyToast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => copyToast.classList.remove('show'), 2200);
}

/* ── Build card HTML ─────────────────────────────────────────────────────────── */
function buildCard(v, index) {
  const ytUrl   = `https://www.youtube.com/watch?v=${esc(v.id)}`;
  const thumb   = thumbProxy(v.thumbnail);
  const dur     = parseDuration(v.duration);
  const views   = formatViews(v.viewCount);
  const dateStr = formatDate(v.publishedAt);

  const delay = (index % 12) * 40; // staggered animation

  return `
<article class="video-card" style="animation-delay:${delay}ms" data-vid="${esc(v.id)}">
  <div class="thumb-wrap">
    <img
      src="${esc(thumb)}"
      alt="${esc(v.title)}"
      loading="lazy"
      onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\\'http://www.w3.org/2000/svg\\' width=\\'320\\' height=\\'180\\' viewBox=\\'0 0 320 180\\'%3E%3Crect fill=\\'%231e1e28\\' width=\\'320\\' height=\\'180\\'/%3E%3Ctext x=\\'50%25\\' y=\\'50%25\\' fill=\\'%23606075\\' font-size=\\'14\\' text-anchor=\\'middle\\' dy=\\'.35em\\'%3ENo Image%3C/text%3E%3C/svg%3E'"
    />
    ${dur ? `<span class="thumb-duration">${esc(dur)}</span>` : ''}
    <div class="thumb-overlay">
      <a class="play-btn" href="${esc(ytUrl)}" target="_blank" rel="noopener" aria-label="Watch on YouTube">
        <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
      </a>
    </div>
  </div>

  <div class="card-body">
    <h2 class="card-title" title="${esc(v.title)}">${esc(v.title)}</h2>

    <div class="card-meta">
      <span class="channel-name meta-item">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        ${esc(v.channelTitle)}
      </span>

      ${views ? `
      <span class="meta-item">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
        ${esc(views)}
      </span>` : ''}

      ${dateStr ? `
      <span class="meta-item">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
        ${esc(dateStr)}
      </span>` : ''}
    </div>

    ${v.description ? `<p class="card-desc">${esc(v.description)}</p>` : ''}
  </div>

  <div class="card-footer">
    <a class="btn-link btn-watch" href="${esc(ytUrl)}" target="_blank" rel="noopener" id="watch-${esc(v.id)}">
      <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>
      Watch
    </a>
    <button class="btn-link btn-copy" id="copy-${esc(v.id)}" data-url="${esc(ytUrl)}" aria-label="Copy video link">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
      Copy Link
    </button>
  </div>
</article>`;
}

/* ── Fetch videos ────────────────────────────────────────────────────────────── */
async function fetchVideos() {
  if (state.loading || state.exhausted) return;
  state.loading = true;
  showLoading(true);
  hideError();

  const params = new URLSearchParams({ q: state.query });
  if (state.nextPageToken) params.set('pageToken', state.nextPageToken);

  try {
    const res  = await fetch(`/api/search?${params}`);
    const data = await res.json();

    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

    const { videos, nextPageToken } = data;

    if (videos.length === 0 && !state.nextPageToken) {
      showError('No videos found for your search. Try different keywords.');
      state.exhausted = true;
    } else {
      appendCards(videos);
      state.nextPageToken = nextPageToken || null;
      if (!nextPageToken) {
        state.exhausted = true;
        endMsg.classList.remove('hidden');
      }
    }

  } catch (err) {
    showError(`Error: ${err.message}`);
  } finally {
    state.loading = false;
    showLoading(false);
  }
}

/* ── Append cards ────────────────────────────────────────────────────────────── */
let totalLoaded = 0;

function appendCards(videos) {
  const startIndex = totalLoaded;
  const html = videos.map((v, i) => buildCard(v, startIndex + i)).join('');
  resultsGrid.insertAdjacentHTML('beforeend', html);
  totalLoaded += videos.length;

  // Update meta line
  resultsMeta.textContent = `Showing ${totalLoaded} result${totalLoaded !== 1 ? 's' : ''} for "${state.query}"`;
}

/* ── Event Delegation for Copy Link ─────────────────────────────────────────── */
resultsGrid.addEventListener('click', e => {
  const copyBtn = e.target.closest('.btn-copy');
  if (copyBtn) {
    handleCopy(copyBtn.dataset.url);
  }
});

async function handleCopy(url) {
  try {
    await navigator.clipboard.writeText(url);
    showToast('✓ Link copied to clipboard!');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.style.position = 'fixed';
    ta.style.opacity  = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast('✓ Link copied!');
  }
}

/* ── UI helpers ──────────────────────────────────────────────────────────────── */
function showLoading(v) {
  loadingEl.classList.toggle('hidden', !v);
}
function showError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.remove('hidden');
}
function hideError() {
  errorBox.classList.add('hidden');
}

function resetResults() {
  resultsGrid.innerHTML = '';
  resultsMeta.classList.add('hidden');
  endMsg.classList.add('hidden');
  hideError();
  state.nextPageToken = null;
  state.exhausted     = false;
  totalLoaded         = 0;
}

/* ── Infinite scroll via IntersectionObserver ────────────────────────────────── */
const observer = new IntersectionObserver(entries => {
  if (entries[0].isIntersecting && !state.loading && !state.exhausted) {
    fetchVideos();
  }
}, { rootMargin: '0px 0px 400px 0px' });

observer.observe(sentinel);

/* ── Scroll to Top ───────────────────────────────────────────────────────────── */
window.addEventListener('scroll', () => {
  if (window.scrollY > 500) {
    scrollToTopBtn?.classList.add('visible');
  } else {
    scrollToTopBtn?.classList.remove('visible');
  }
});

scrollToTopBtn?.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

/* ── Search submit ────────────────────────────────────────────────────────────── */
searchForm.addEventListener('submit', e => {
  e.preventDefault();
  const q = searchInput.value.trim();
  if (!q) return;

  landingEl.classList.add('hidden');
  state.query = q;
  resetResults();
  resultsMeta.classList.remove('hidden');
  fetchVideos();
});

/* ── Focus input on load ─────────────────────────────────────────────────────── */
window.addEventListener('DOMContentLoaded', () => {
  searchInput.focus();
});
