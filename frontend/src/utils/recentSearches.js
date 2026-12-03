const recentSearchKey = (userId) => `needhub_recent_searches_${userId}`;

export function getRecentSearches(userId) {
  const stored = localStorage.getItem(recentSearchKey(userId));
  if (!stored) return [];
  const searches = JSON.parse(stored);
  if (!Array.isArray(searches) || searches.some((item) => (
    typeof item.label !== 'string' || typeof item.url !== 'string'
    || typeof item.createdAt !== 'string' || Number.isNaN(Date.parse(item.createdAt))
  ))) {
    throw new Error('Recent search data is invalid');
  }
  return searches.slice(0, 8);
}

export function saveRecentSearch(userId, search) {
  const searches = getRecentSearches(userId);
  const updated = [
    { ...search, createdAt: new Date().toISOString() },
    ...searches.filter((item) => item.url !== search.url),
  ].slice(0, 8);
  localStorage.setItem(recentSearchKey(userId), JSON.stringify(updated));
  return updated;
}

export function clearRecentSearches(userId) {
  localStorage.removeItem(recentSearchKey(userId));
}
