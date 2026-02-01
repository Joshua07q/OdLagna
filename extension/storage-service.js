// Storage Management Service for Od Lagna
// Monitors storage quota, manages cleanup, and compresses data

class StorageService {
  constructor(db, screenshotService) {
    this.db = db;
    this.screenshotService = screenshotService;
    
    // Storage thresholds
    this.thresholds = {
      warning: 0.80, // 80% usage
      critical: 0.90, // 90% usage
      maxScreenshots: 1000,
      maxSeeds: 10000
    };
    
    // Monitoring state
    this.monitoring = false;
    this.monitorInterval = null;
    this.lastCheck = null;
    
    // Storage stats
    this.stats = {
      usage: 0,
      quota: 0,
      percentage: 0,
      seeds: 0,
      screenshots: 0,
      embeddings: 0,
      lastUpdated: null
    };
  }

  /**
   * Initialize storage service
   */
  async init() {
    await this.updateStats();
    this.startMonitoring();
    console.log('[Storage] Service initialized');
  }

  /**
   * Start monitoring storage usage
   */
  startMonitoring() {
    if (this.monitoring) {
      return;
    }
    
    this.monitoring = true;
    
    // Check storage every 5 minutes
    this.monitorInterval = setInterval(() => {
      this.checkStorage().catch(err => {
        console.error('[Storage] Monitoring check failed:', err);
      });
    }, 5 * 60 * 1000);
    
    // Initial check
    this.checkStorage();
    
    console.log('[Storage] Monitoring started');
  }

  /**
   * Stop monitoring storage usage
   */
  stopMonitoring() {
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval);
      this.monitorInterval = null;
    }
    this.monitoring = false;
    console.log('[Storage] Monitoring stopped');
  }

  /**
   * Check storage and trigger warnings/cleanup if needed
   */
  async checkStorage() {
    await this.updateStats();
    
    const { percentage } = this.stats;
    
    console.log('[Storage] Current usage:', percentage.toFixed(2) + '%');
    
    // Check thresholds
    if (percentage >= this.thresholds.critical * 100) {
      console.warn('[Storage] CRITICAL: Storage usage at', percentage.toFixed(2) + '%');
      await this.handleCriticalStorage();
    } else if (percentage >= this.thresholds.warning * 100) {
      console.warn('[Storage] WARNING: Storage usage at', percentage.toFixed(2) + '%');
      await this.handleWarningStorage();
    }
    
    this.lastCheck = Date.now();
  }

  /**
   * Update storage statistics
   */
  async updateStats() {
    try {
      // Get storage estimate
      if (navigator.storage && navigator.storage.estimate) {
        const estimate = await navigator.storage.estimate();
        this.stats.usage = estimate.usage || 0;
        this.stats.quota = estimate.quota || 0;
        this.stats.percentage = this.stats.quota > 0 ? 
          (this.stats.usage / this.stats.quota) * 100 : 0;
      }
      
      // Count records - check if database is available
      if (!this.db || !this.db.init) {
        console.warn('[Storage] Database not initialized. Using default counts.');
        this.stats.seeds = 0;
        this.stats.screenshots = 0;
        this.stats.embeddings = 0;
      } else {
        const dbInstance = await this.db.init();
        this.stats.seeds = await this.countRecords(dbInstance, 'seeds');
        this.stats.screenshots = await this.countRecords(dbInstance, 'screenshots');
        this.stats.embeddings = await this.countRecords(dbInstance, 'embeddings');
      }
      
      this.stats.lastUpdated = Date.now();
      
      return this.stats;
    } catch (err) {
      console.error('[Storage] Failed to update stats:', err);
      console.warn('[Storage] Returning stats with default values');
      return this.stats;
    }
  }

  /**
   * Count records in a store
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
   * Handle warning level storage
   */
  async handleWarningStorage() {
    // Notify user
    this.notifyUser('warning', 
      `Storage usage at ${this.stats.percentage.toFixed(0)}%. Consider cleaning up old data.`
    );
    
    // Suggest cleanup
    const suggestions = await this.getCleanupSuggestions();
    console.log('[Storage] Cleanup suggestions:', suggestions);
  }

  /**
   * Handle critical level storage
   */
  async handleCriticalStorage() {
    // Notify user
    this.notifyUser('critical', 
      `Storage critically low at ${this.stats.percentage.toFixed(0)}%. Automatic cleanup will begin.`
    );
    
    // Perform automatic cleanup
    await this.performAutoCleanup();
  }

  /**
   * Get cleanup suggestions
   */
  async getCleanupSuggestions() {
    const suggestions = [];
    
    // Check screenshot count
    if (this.stats.screenshots > this.thresholds.maxScreenshots) {
      const excess = this.stats.screenshots - this.thresholds.maxScreenshots;
      suggestions.push({
        type: 'screenshots',
        action: 'delete_old',
        count: excess,
        estimatedSavings: excess * 500 * 1024 // Estimate 500KB per screenshot
      });
    }
    
    // Check seed count
    if (this.stats.seeds > this.thresholds.maxSeeds) {
      const excess = this.stats.seeds - this.thresholds.maxSeeds;
      suggestions.push({
        type: 'seeds',
        action: 'delete_old',
        count: excess,
        estimatedSavings: excess * 50 * 1024 // Estimate 50KB per seed
      });
    }
    
    // Suggest compression
    suggestions.push({
      type: 'screenshots',
      action: 'compress',
      count: this.stats.screenshots,
      estimatedSavings: this.stats.screenshots * 100 * 1024 // Estimate 100KB savings per screenshot
    });
    
    return suggestions;
  }

  /**
   * Perform automatic cleanup
   */
  async performAutoCleanup() {
    console.log('[Storage] Starting automatic cleanup...');
    
    const results = {
      screenshotsDeleted: 0,
      seedsDeleted: 0,
      spaceSaved: 0
    };
    
    try {
      // Delete old screenshots first (largest space savings)
      if (this.stats.screenshots > this.thresholds.maxScreenshots) {
        const keepCount = Math.floor(this.thresholds.maxScreenshots * 0.8); // Keep 80% of max
        const deleted = await this.screenshotService.cleanup(keepCount);
        results.screenshotsDeleted = deleted;
        console.log('[Storage] Deleted', deleted, 'old screenshots');
      }
      
      // Delete old seeds if still needed
      if (this.stats.seeds > this.thresholds.maxSeeds) {
        const keepCount = Math.floor(this.thresholds.maxSeeds * 0.8);
        const deleted = await this.cleanupOldSeeds(keepCount);
        results.seedsDeleted = deleted;
        console.log('[Storage] Deleted', deleted, 'old seeds');
      }
      
      // Update stats
      await this.updateStats();
      
      console.log('[Storage] Automatic cleanup complete:', results);
      
      // Notify user
      this.notifyUser('success', 
        `Cleanup complete. Deleted ${results.screenshotsDeleted} screenshots and ${results.seedsDeleted} seeds.`
      );
      
      return results;
    } catch (err) {
      console.error('[Storage] Automatic cleanup failed:', err);
      throw err;
    }
  }

  /**
   * Clean up old seeds
   */
  async cleanupOldSeeds(keepCount) {
    const dbInstance = await this.db.init();
    
    return new Promise((resolve, reject) => {
      const transaction = dbInstance.transaction(['seeds'], 'readwrite');
      const store = transaction.objectStore('seeds');
      const index = store.index('timestamp');
      const request = index.openCursor(null, 'prev');
      
      let count = 0;
      let deleted = 0;
      
      request.onsuccess = (event) => {
        const cursor = event.target.result;
        if (cursor) {
          count++;
          if (count > keepCount) {
            cursor.delete();
            deleted++;
          }
          cursor.continue();
        } else {
          resolve(deleted);
        }
      };
      
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Compress existing screenshots
   */
  async compressScreenshots(batchSize = 10) {
    console.log('[Storage] Starting screenshot compression...');
    
    try {
      const dbInstance = await this.db.init();
      const transaction = dbInstance.transaction(['screenshots'], 'readonly');
      const store = transaction.objectStore('screenshots');
      const request = store.getAll();
      
      const screenshots = await new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      
      let compressed = 0;
      let spaceSaved = 0;
      
      // Process in batches
      for (let i = 0; i < screenshots.length; i += batchSize) {
        const batch = screenshots.slice(i, i + batchSize);
        
        for (const screenshot of batch) {
          try {
            const originalSize = screenshot.fullSize?.size || 0;
            
            // Skip if already small enough
            if (originalSize < 300 * 1024) {
              continue;
            }
            
            // Convert blob to data URL
            const dataUrl = await this.blobToDataUrl(screenshot.fullSize);
            
            // Compress
            const compressedBlob = await this.screenshotService.compressImage(
              dataUrl, 
              300 * 1024 // Target 300KB
            );
            
            // Save compressed version
            await this.db.saveScreenshot(
              screenshot.seedId,
              compressedBlob,
              screenshot.thumbnail
            );
            
            compressed++;
            spaceSaved += (originalSize - compressedBlob.size);
            
            console.log('[Storage] Compressed screenshot:', screenshot.seedId, 
              'saved', ((originalSize - compressedBlob.size) / 1024).toFixed(0), 'KB');
          } catch (err) {
            console.error('[Storage] Failed to compress screenshot:', screenshot.seedId, err);
          }
        }
        
        // Small delay between batches
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      console.log('[Storage] Compression complete:', compressed, 'screenshots,', 
        (spaceSaved / 1024 / 1024).toFixed(2), 'MB saved');
      
      return { compressed, spaceSaved };
    } catch (err) {
      console.error('[Storage] Screenshot compression failed:', err);
      throw err;
    }
  }

  /**
   * Convert blob to data URL
   */
  async blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  /**
   * Get storage statistics
   */
  getStats() {
    return {
      ...this.stats,
      percentageFormatted: this.stats.percentage.toFixed(2) + '%',
      usageFormatted: this.formatBytes(this.stats.usage),
      quotaFormatted: this.formatBytes(this.stats.quota),
      availableFormatted: this.formatBytes(this.stats.quota - this.stats.usage)
    };
  }

  /**
   * Format bytes to human readable
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * Notify user about storage issues
   */
  notifyUser(level, message) {
    console.log(`[Storage] ${level.toUpperCase()}:`, message);
    
    // Send message to popup if open
    chrome.runtime.sendMessage({
      type: 'STORAGE_NOTIFICATION',
      level,
      message
    }).catch(() => {
      // Popup not open, ignore
    });
    
    // Show browser notification for critical issues
    if (level === 'critical' && chrome.notifications) {
      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon48.png',
        title: 'Od Lagna Storage Alert',
        message: message,
        priority: 2
      });
    }
  }

  /**
   * Manually trigger cleanup
   */
  async manualCleanup(options = {}) {
    const {
      deleteOldScreenshots = true,
      deleteOldSeeds = false,
      compressScreenshots = true,
      keepScreenshotCount = 1000,
      keepSeedCount = 10000
    } = options;
    
    console.log('[Storage] Starting manual cleanup with options:', options);
    
    const results = {
      screenshotsDeleted: 0,
      seedsDeleted: 0,
      screenshotsCompressed: 0,
      spaceSaved: 0
    };
    
    try {
      if (deleteOldScreenshots) {
        results.screenshotsDeleted = await this.screenshotService.cleanup(keepScreenshotCount);
      }
      
      if (deleteOldSeeds) {
        results.seedsDeleted = await this.cleanupOldSeeds(keepSeedCount);
      }
      
      if (compressScreenshots) {
        const compression = await this.compressScreenshots();
        results.screenshotsCompressed = compression.compressed;
        results.spaceSaved += compression.spaceSaved;
      }
      
      // Update stats
      await this.updateStats();
      
      console.log('[Storage] Manual cleanup complete:', results);
      return results;
    } catch (err) {
      console.error('[Storage] Manual cleanup failed:', err);
      throw err;
    }
  }

  /**
   * Destroy service
   */
  destroy() {
    this.stopMonitoring();
    console.log('[Storage] Service destroyed');
  }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.StorageService = StorageService;
}
