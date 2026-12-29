const BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000';

async function call(path, options) {
  const res = await fetch(`${BASE}${path}`, options);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || `Lỗi ${res.status}`);
  return res.json();
}

export const getHealth = () => call('/api/health');
export const getBooks = () => call('/api/books');
export const getDeck = (id) => call(`/api/decks/${id}`);
export const ask = (question, scope) =>
  call('/api/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, ...scope }),
  });
export const pageImage = (deckId, page) => `/pages/${deckId}/${page}.webp`;

export async function getSlidePhotosManifest() {
  try {
    const res = await fetch('/slide-photos/manifest.json');
    if (!res.ok) return { byDeck: {}, byBook: {}, featured: [] };
    return await res.json();
  } catch {
    return { byDeck: {}, byBook: {}, featured: [] };
  }
}
