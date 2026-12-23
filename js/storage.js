/* ==========================================================================
   ローカル永続ストレージ & JSONバックアップ管理 (Storage Manager)
   ========================================================================== */

window.PokeStorage = (function () {
  const KEY_ACTIVE = 'poke_luck_active_match_v1';
  const KEY_HISTORY = 'poke_luck_saved_history_v1';
  const KEY_THEME = 'poke_luck_theme_v1';

  function safeParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function loadActiveEvents() {
    const data = safeParse(localStorage.getItem(KEY_ACTIVE), []);
    return Array.isArray(data) ? data : [];
  }

  function saveActiveEvents(events) {
    try {
      localStorage.setItem(KEY_ACTIVE, JSON.stringify(events || []));
    } catch (_) {}
  }

  function loadHistory() {
    const data = safeParse(localStorage.getItem(KEY_HISTORY), []);
    return Array.isArray(data) ? data : [];
  }

  function saveHistory(matches) {
    try {
      localStorage.setItem(KEY_HISTORY, JSON.stringify(matches || []));
    } catch (_) {}
  }

  function addMatchToHistory(matchObj) {
    const list = loadHistory();
    list.unshift(matchObj);
    saveHistory(list);
    return list;
  }

  function deleteMatchFromHistory(matchId) {
    const list = loadHistory().filter((m) => m.id !== matchId);
    saveHistory(list);
    return list;
  }

  function clearAllHistory() {
    saveHistory([]);
    return [];
  }

  function loadTheme() {
    try {
      return localStorage.getItem(KEY_THEME) || 'light';
    } catch (_) {
      return 'light';
    }
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(KEY_THEME, theme);
    } catch (_) {}
  }

  return {
    loadActiveEvents,
    saveActiveEvents,
    loadHistory,
    saveHistory,
    addMatchToHistory,
    deleteMatchFromHistory,
    clearAllHistory,
    loadTheme,
    saveTheme
  };
})();
