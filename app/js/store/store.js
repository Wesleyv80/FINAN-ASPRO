/**
 * STORE.JS — Reactive State Manager (Observer Pattern)
 */

class Store {
  constructor() {
    this._state = {};
    this._listeners = {};
  }

  getState(key) {
    return this._state[key];
  }

  setState(key, value) {
    this._state[key] = value;
    this._notify(key, value);
  }

  subscribe(key, callback) {
    if (!this._listeners[key]) this._listeners[key] = [];
    this._listeners[key].push(callback);
    // Return unsubscribe function
    return () => {
      this._listeners[key] = this._listeners[key].filter(cb => cb !== callback);
    };
  }

  _notify(key, value) {
    const listeners = this._listeners[key] || [];
    listeners.forEach(cb => {
      try { cb(value); } catch (e) { console.error('Store listener error:', e); }
    });
    // Also notify wildcard listeners
    const wildcards = this._listeners['*'] || [];
    wildcards.forEach(cb => {
      try { cb(key, value); } catch (e) { console.error('Store wildcard error:', e); }
    });
  }
}

export const store = new Store();

// Initialize default UI state
store.setState('theme', localStorage.getItem('theme') || 'light');
store.setState('currentScreen', 'dashboard');
store.setState('currentMonth', new Date().toISOString().slice(0, 7)); // "YYYY-MM"
store.setState('preferredCurrency', localStorage.getItem('currency') || 'BRL');
store.setState('lastBackupDate', localStorage.getItem('lastBackupDate') || null);

// Persist theme changes
store.subscribe('theme', (theme) => {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('theme', theme);
});

// Apply theme on load
document.documentElement.setAttribute('data-theme', store.getState('theme'));
