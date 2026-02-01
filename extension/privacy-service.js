// Privacy Service for Od Lagna
// Handles privacy controls, domain exclusions, and data retention policies

class PrivacyService {
  constructor(db) {
    this.db = db;
    
    // Default privacy settings
    this.settings = {
      excludedDomains: [],
      sensitiveDomainPatterns: [
        // Banking and financial
        'bank', 'banking', 'paypal', 'venmo', 'stripe', 'square',
        // Medical and health
        'health', 'medical', 'hospital', 'doctor', 'patient',
        // Government and legal
        'irs.gov', 'gov', 'court', 'legal',
        // Private/sensitive
        'private', 'confidential', 'secure'
      ],
      autoSkipSensitive: true,
      dataRetentionDays: 90, // 0 = keep forever
      autoCleanup: true,
      captureEnabled: true
    };
  }

  /**
   * Initialize privacy service
   */
  async init() {
    await this.loadSettings();
    
    // Schedule periodic cleanup if enabled
    if (this.settings.autoCleanup && this.settings.dataRetentionDays > 0) {
      this.scheduleCleanup();
    }
    
    console.log('[Privacy] Service initialized');
  }

  /**
   * Load privacy settings from storage
   */
  async loadSettings() {
    try {
      if (!this.db || !this.db.getSetting) {
        throw new Error('Database not initialized. Cannot load privacy settings.');
      }
      const stored = await this.db.getSetting('privacySettings');
      if (stored) {
        this.settings = { ...this.settings, ...stored };
      }
    } catch (err) {
      console.error('[Privacy] Failed to load settings:', err);
      console.warn('[Privacy] Using default privacy settings');
    }
  }

  /**
   * Save privacy settings to storage
   */
  async saveSettings() {
    try {
      await this.db.saveSetting('privacySettings', this.settings);
      console.log('[Privacy] Settings saved');
    } catch (err) {
      console.error('[Privacy] Failed to save settings:', err);
    }
  }

  /**
   * Check if URL should be captured
   * @param {string} url - URL to check
   * @returns {boolean} True if should capture, false if should skip
   */
  shouldCaptureUrl(url) {
    // Check if capture is globally disabled
    if (!this.settings.captureEnabled) {
      return false;
    }

    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname.toLowerCase();
      const fullUrl = url.toLowerCase();

      // Check excluded domains
      for (const domain of this.settings.excludedDomains) {
        if (hostname.includes(domain.toLowerCase())) {
          console.log('[Privacy] Skipping excluded domain:', hostname);
          return false;
        }
      }

      // Check sensitive patterns if auto-skip is enabled
      if (this.settings.autoSkipSensitive) {
        for (const pattern of this.settings.sensitiveDomainPatterns) {
          if (hostname.includes(pattern.toLowerCase()) || fullUrl.includes(pattern.toLowerCase())) {
            console.log('[Privacy] Skipping sensitive page:', hostname);
            return false;
          }
        }
      }

      return true;
    } catch (err) {
      console.error('[Privacy] Error checking URL:', err);
      return false;
    }
  }

  /**
   * Add domain to exclusion list
   * @param {string} domain - Domain to exclude
   */
  async addExcludedDomain(domain) {
    const normalized = domain.toLowerCase().trim();
    if (!this.settings.excludedDomains.includes(normalized)) {
      this.settings.excludedDomains.push(normalized);
      await this.saveSettings();
      console.log('[Privacy] Added excluded domain:', normalized);
    }
  }

  /**
   * Remove domain from exclusion list
   * @param {string} domain - Domain to remove
   */
  async removeExcludedDomain(domain) {
    const normalized = domain.toLowerCase().trim();
    const index = this.settings.excludedDomains.indexOf(normalized);
    if (index !== -1) {
      this.settings.excludedDomains.splice(index, 1);
      await this.saveSettings();
      console.log('[Privacy] Removed excluded domain:', normalized);
    }
  }

  /**
   * Get list of excluded domains
   * @returns {string[]}
   */
  getExcludedDomains() {
    return [...this.settings.excludedDomains];
  }

  /**
   * Update privacy setting
   * @param {string} key - Setting key
   * @param {any} value - Setting value
   */
  async updateSetting(key, value) {
    if (key in this.settings) {
      this.settings[key] = value;
      await this.saveSettings();
      
      // Reschedule cleanup if retention settings changed
      if ((key === 'autoCleanup' || key === 'dataRetentionDays') && this.settings.autoCleanup) {
        this.scheduleCleanup();
      }
    }
  }

  /**
   * Get privacy setting
   * @param {string} key - Setting key
   * @returns {any}
   */
  getSetting(key) {
    return this.settings[key];
  }

  /**
   * Get all privacy settings
   * @returns {Object}
   */
  getAllSettings() {
    return { ...this.settings };
  }

  /**
   * Schedule periodic cleanup based on retention policy
   */
  scheduleCleanup() {
    // Clear existing interval
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }

    // Run cleanup daily
    this.cleanupInterval = setInterval(() => {
      this.cleanupOldData().catch(err => {
        console.error('[Privacy] Scheduled cleanup failed:', err);
      });
    }, 24 * 60 * 60 * 1000); // 24 hours

    // Run initial cleanup
    this.cleanupOldData().catch(err => {
      console.error('[Privacy] Initial cleanup failed:', err);
    });
  }

  /**
   * Clean up old data based on retention policy
   * @returns {Promise<{seeds: number, screenshots: number, embeddings: number, chatHistory: number}>}
   */
  async cleanupOldData() {
    if (!this.settings.autoCleanup || this.settings.dataRetentionDays === 0) {
      console.log('[Privacy] Auto-cleanup disabled or retention set to forever');
      return { seeds: 0, screenshots: 0, embeddings: 0, chatHistory: 0 };
    }

    console.log('[Privacy] Starting cleanup of data older than', this.settings.dataRetentionDays, 'days');

    const cutoffTime = Date.now() - (this.settings.dataRetentionDays * 24 * 60 * 60 * 1000);
    const deleted = {
      seeds: 0,
      screenshots: 0,
      embeddings: 0,
      chatHistory: 0
    };

    try {
      if (!this.db || !this.db.init) {
        throw new Error('Database not initialized. Cannot perform cleanup.');
      }
      const dbInstance = await this.db.init();

      // Delete old seeds
      const seedsDeleted = await this.deleteOldRecords(dbInstance, 'seeds', 'timestamp', cutoffTime);
      deleted.seeds = seedsDeleted;

      // Delete old screenshots
      const screenshotsDeleted = await this.deleteOldRecords(dbInstance, 'screenshots', 'timestamp', cutoffTime);
      deleted.screenshots = screenshotsDeleted;

      // Delete old embeddings
      const embeddingsDeleted = await this.deleteOldRecords(dbInstance, 'embeddings', 'timestamp', cutoffTime);
      deleted.embeddings = embeddingsDeleted;

      // Delete old chat history
      const chatDeleted = await this.deleteOldRecords(dbInstance, 'chatHistory', 'timestamp', cutoffTime);
      deleted.chatHistory = chatDeleted;

      console.log('[Privacy] Cleanup complete:', deleted);
      return deleted;
    } catch (err) {
      console.error('[Privacy] Cleanup failed:', err);
      throw err;
    }
  }

  /**
   * Delete old records from a store
   * @param {IDBDatabase} db - Database instance
   * @param {string} storeName - Store name
   * @param {string} indexName - Index name for timestamp
   * @param {number} cutoffTime - Cutoff timestamp
   * @returns {Promise<number>} Number of records deleted
   */
  async deleteOldRecords(db, storeName, indexName, cutoffTime) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const index = store.index(indexName);
      const range = IDBKeyRange.upperBound(cutoffTime);
      const request = index.openCursor(range);

      let count = 0;

      request.onsuccess = (event) => {
        const cursor = event.target.result;
        if (cursor) {
          cursor.delete();
          count++;
          cursor.continue();
        } else {
          console.log(`[Privacy] Deleted ${count} old records from ${storeName}`);
          resolve(count);
        }
      };

      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clear all user data
   * @returns {Promise<void>}
   */
  async clearAllData() {
    console.log('[Privacy] Clearing all user data...');

    try {
      const dbInstance = await this.db.init();

      // Clear all stores
      const stores = ['seeds', 'screenshots', 'embeddings', 'chatHistory', 'vectorIndex'];
      
      for (const storeName of stores) {
        await new Promise((resolve, reject) => {
          const transaction = dbInstance.transaction([storeName], 'readwrite');
          const store = transaction.objectStore(storeName);
          const request = store.clear();

          request.onsuccess = () => {
            console.log(`[Privacy] Cleared ${storeName}`);
            resolve();
          };
          request.onerror = () => reject(request.error);
        });
      }

      // Clear chrome.storage
      await chrome.storage.local.clear();

      console.log('[Privacy] All data cleared successfully');
    } catch (err) {
      console.error('[Privacy] Failed to clear data:', err);
      throw err;
    }
  }

  /**
   * Export privacy report
   * @returns {Promise<Object>} Privacy report with data statistics
   */
  async getPrivacyReport() {
    try {
      const dbInstance = await this.db.init();
      
      const report = {
        timestamp: Date.now(),
        settings: this.getAllSettings(),
        dataStats: {
          seeds: 0,
          screenshots: 0,
          embeddings: 0,
          chatMessages: 0
        },
        storageUsage: {
          estimated: 0,
          quota: 0,
          percentage: 0
        }
      };

      // Count records in each store
      const stores = ['seeds', 'screenshots', 'embeddings', 'chatHistory'];
      for (const storeName of stores) {
        const count = await this.countRecords(dbInstance, storeName);
        if (storeName === 'chatHistory') {
          report.dataStats.chatMessages = count;
        } else {
          report.dataStats[storeName] = count;
        }
      }

      // Get storage usage
      if (navigator.storage && navigator.storage.estimate) {
        const estimate = await navigator.storage.estimate();
        report.storageUsage.estimated = estimate.usage || 0;
        report.storageUsage.quota = estimate.quota || 0;
        report.storageUsage.percentage = estimate.quota ? 
          ((estimate.usage / estimate.quota) * 100).toFixed(2) : 0;
      }

      return report;
    } catch (err) {
      console.error('[Privacy] Failed to generate report:', err);
      throw err;
    }
  }

  /**
   * Count records in a store
   * @param {IDBDatabase} db - Database instance
   * @param {string} storeName - Store name
   * @returns {Promise<number>}
   */
  async countRecords(db, storeName) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.count();

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Delete activity by ID
   * Requirement 8.2: Support activity deletion
   * @param {number} activityId - Activity ID to delete
   * @returns {Promise<void>}
   */
  async deleteActivity(activityId) {
    try {
      if (!this.db || !this.db.deleteActivity) {
        throw new Error('Database not initialized. Cannot delete activity.');
      }
      
      await this.db.deleteActivity(activityId);
      console.log('[Privacy] Activity deleted:', activityId);
    } catch (err) {
      console.error('[Privacy] Failed to delete activity:', err);
      throw err;
    }
  }

  /**
   * Delete activities by date range
   * Requirement 8.2: Support bulk deletion by date range
   * @param {number} startTime - Start timestamp
   * @param {number} endTime - End timestamp
   * @returns {Promise<number>} Number of activities deleted
   */
  async deleteActivitiesByDateRange(startTime, endTime) {
    try {
      if (!this.db || !this.db.deleteActivitiesByDateRange) {
        throw new Error('Database not initialized. Cannot delete activities.');
      }
      
      const deleted = await this.db.deleteActivitiesByDateRange(startTime, endTime);
      console.log('[Privacy] Deleted', deleted, 'activities in date range');
      return deleted;
    } catch (err) {
      console.error('[Privacy] Failed to delete activities by date range:', err);
      throw err;
    }
  }

  /**
   * Delete all activities
   * @returns {Promise<number>} Number of activities deleted
   */
  async deleteAllActivities() {
    try {
      if (!this.db || !this.db.init) {
        throw new Error('Database not initialized. Cannot delete activities.');
      }
      
      const dbInstance = await this.db.init();
      
      return new Promise((resolve, reject) => {
        const transaction = dbInstance.transaction(['activities'], 'readwrite');
        const store = transaction.objectStore('activities');
        const countRequest = store.count();
        
        countRequest.onsuccess = () => {
          const count = countRequest.result;
          const clearRequest = store.clear();
          
          clearRequest.onsuccess = () => {
            console.log('[Privacy] Deleted all', count, 'activities');
            resolve(count);
          };
          clearRequest.onerror = () => reject(clearRequest.error);
        };
        countRequest.onerror = () => reject(countRequest.error);
      });
    } catch (err) {
      console.error('[Privacy] Failed to delete all activities:', err);
      throw err;
    }
  }

  /**
   * Delete activities by domain
   * @param {string} domain - Domain to delete activities for
   * @returns {Promise<number>} Number of activities deleted
   */
  async deleteActivitiesByDomain(domain) {
    try {
      if (!this.db || !this.db.init) {
        throw new Error('Database not initialized. Cannot delete activities.');
      }
      
      const dbInstance = await this.db.init();
      
      return new Promise((resolve, reject) => {
        const transaction = dbInstance.transaction(['activities'], 'readwrite');
        const store = transaction.objectStore('activities');
        const index = store.index('domain');
        const request = index.openCursor(IDBKeyRange.only(domain));
        
        let deleted = 0;
        
        request.onsuccess = (event) => {
          const cursor = event.target.result;
          if (cursor) {
            cursor.delete();
            deleted++;
            cursor.continue();
          } else {
            console.log('[Privacy] Deleted', deleted, 'activities for domain:', domain);
            resolve(deleted);
          }
        };
        request.onerror = () => reject(request.error);
      });
    } catch (err) {
      console.error('[Privacy] Failed to delete activities by domain:', err);
      throw err;
    }
  }

  /**
   * Stop cleanup interval
   */
  destroy() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.PrivacyService = PrivacyService;
}
