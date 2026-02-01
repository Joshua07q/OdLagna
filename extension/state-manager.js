// State Manager - Persistent state management for Od Lagna

class StateManager {
  constructor() {
    this.listeners = new Map();
    this.cache = {};
  }

  // Get data from storage
  async get(keys) {
    return new Promise((resolve) => {
      chrome.storage.local.get(keys, (result) => {
        resolve(result);
      });
    });
  }

  // Set data in storage
  async set(data) {
    return new Promise((resolve) => {
      chrome.storage.local.set(data, () => {
        // Notify listeners
        Object.keys(data).forEach(key => {
          if (this.listeners.has(key)) {
            this.listeners.get(key).forEach(callback => {
              callback(data[key]);
            });
          }
        });
        resolve();
      });
    });
  }

  // Remove data from storage
  async remove(keys) {
    return new Promise((resolve) => {
      chrome.storage.local.remove(keys, resolve);
    });
  }

  // Subscribe to changes
  subscribe(key, callback) {
    if (!this.listeners.has(key)) {
      this.listeners.set(key, new Set());
    }
    this.listeners.get(key).add(callback);

    // Return unsubscribe function
    return () => {
      const callbacks = this.listeners.get(key);
      if (callbacks) {
        callbacks.delete(callback);
      }
    };
  }

  // Clear all data
  async clear() {
    return new Promise((resolve) => {
      chrome.storage.local.clear(resolve);
    });
  }

  // Get storage usage
  async getUsage() {
    return new Promise((resolve) => {
      chrome.storage.local.getBytesInUse(null, (bytes) => {
        resolve({
          bytes,
          kb: (bytes / 1024).toFixed(2),
          mb: (bytes / 1024 / 1024).toFixed(2)
        });
      });
    });
  }
}

// Export singleton instance
window.StateManager = new StateManager();
