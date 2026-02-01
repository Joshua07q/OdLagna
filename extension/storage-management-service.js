/**
 * Storage Management Service
 * Handles storage quota monitoring, compression, and archival
 * Requirements: 6.4
 */

class StorageManagementService {
  constructor(databaseManager) {
    this.databaseManager = databaseManager;
    
    // Configuration
    this.quotaThreshold = 0.8; // 80% of quota
    this.compressionAge = 30 * 24 * 60 * 60 * 1000; // 30 days
    this.archivalAge = 90 * 24 * 60 * 60 * 1000; // 90 days
    this.checkInterval = 60 * 60 * 1000; // Check every hour
    
    // State
    this.isMonitoring = false;
    this.monitoringIntervalId = null;
    this.lastCheck = null;
    
    console.log('[StorageManagement] Service initialized');
  }

  /**
   * Start monitoring storage quota
   * Requirement 6.4: Check storage usage periodically
   */
  startMonitoring() {
    if (this.isMonitoring) {
      console.log('[StorageManagement] Already monitoring');
      return;
    }

    this.isMonitoring = true;
    
    // Initial check
    this.checkStorageQuota();
    
    // Set up periodic checks
    this.monitoringIntervalId = setInterval(() => {
      this.checkStorageQuota();
    }, this.checkInterval);
    
    console.log('[StorageManagement] Monitoring started, checking every', this.checkInterval, 'ms');
  }

  /**
   * Stop monitoring storage quota
   */
  stopMonitoring() {
    if (!this.isMonitoring) {
      return;
    }

    if (this.monitoringIntervalId) {
      clearInterval(this.monitoringIntervalId);
      this.monitoringIntervalId = null;
    }

    this.isMonitoring = false;
    console.log('[StorageManagement] Monitoring stopped');
  }

  /**
   * Check storage quota and trigger cleanup if needed
   * Requirement 6.4: Calculate percentage of quota used, trigger cleanup when threshold exceeded
   */
  async checkStorageQuota() {
    console.log('[StorageManagement] Checking storage quota');
    this.lastCheck = Date.now();

    try {
      // Get storage estimate
      if (!navigator.storage || !navigator.storage.estimate) {
        console.warn('[StorageManagement] Storage API not available');
        return { usage: 0, quota: 0, percentage: 0 };
      }

      const estimate = await navigator.storage.estimate();
      const usage = estimate.usage || 0;
      const quota = estimate.quota || 0;
      const percentage = quota > 0 ? usage / quota : 0;

      console.log('[StorageManagement] Storage usage:', {
        usage: this.formatBytes(usage),
        quota: this.formatBytes(quota),
        percentage: (percentage * 100).toFixed(2) + '%'
      });

      // Trigger cleanup if threshold exceeded
      // Requirement 6.4: Trigger cleanup when threshold exceeded
      if (percentage >= this.quotaThreshold) {
        console.warn('[StorageManagement] Storage threshold exceeded, triggering cleanup');
        await this.performCleanup();
      }

      return { usage, quota, percentage };
    } catch (err) {
      console.error('[StorageManagement] Error checking storage quota:', err);
      throw err;
    }
  }

  /**
   * Perform storage cleanup
   */
  async performCleanup() {
    console.log('[StorageManagement] Starting cleanup');

    const results = {
      compressed: 0,
      archived: 0,
      deleted: 0,
      bytesFreed: 0
    };

    try {
      // Compress old summaries
      const compressed = await this.compressOldSummaries();
      results.compressed = compressed.count;
      results.bytesFreed += compressed.bytesFreed;

      // Archive very old summaries
      const archived = await this.archiveOldSummaries();
      results.archived = archived.count;
      results.bytesFreed += archived.bytesFreed;

      console.log('[StorageManagement] Cleanup complete:', results);
      return results;
    } catch (err) {
      console.error('[StorageManagement] Error during cleanup:', err);
      throw err;
    }
  }

  /**
   * Compress old summaries
   * Requirement 6.4: Compress old summaries (>30 days)
   */
  async compressOldSummaries() {
    console.log('[StorageManagement] Compressing old summaries');

    const cutoffDate = Date.now() - this.compressionAge;
    
    try {
      // Get old uncompressed summaries
      const activities = await this.databaseManager.getActivitiesBefore(cutoffDate);
      const uncompressed = activities.filter(a => !a.compressed);

      console.log('[StorageManagement] Found', uncompressed.length, 'summaries to compress');

      let count = 0;
      let bytesFreed = 0;

      for (const activity of uncompressed) {
        try {
          const compressed = await this.compressSummary(activity);
          bytesFreed += compressed.bytesFreed;
          count++;
        } catch (err) {
          console.error('[StorageManagement] Error compressing activity:', activity.id, err);
        }
      }

      console.log('[StorageManagement] Compressed', count, 'summaries, freed', this.formatBytes(bytesFreed));
      return { count, bytesFreed };
    } catch (err) {
      console.error('[StorageManagement] Error compressing summaries:', err);
      throw err;
    }
  }

  /**
   * Compress a single summary
   * Requirement 6.4: Use gzip or similar compression
   */
  async compressSummary(activity) {
    // Calculate original size
    const originalSize = this.calculateSize(activity.summary);

    // Compress summary text using simple compression
    // In a real implementation, you'd use pako or similar for gzip
    const compressed = this.simpleCompress(activity.summary.text);

    // Update activity with compressed data
    const updatedActivity = {
      ...activity,
      summary: {
        ...activity.summary,
        text: compressed,
        compressed: true,
        originalSize,
        compressedAt: Date.now()
      }
    };

    // Save to database
    await this.databaseManager.updateActivity(updatedActivity);

    const newSize = this.calculateSize(updatedActivity.summary);
    const bytesFreed = originalSize - newSize;

    console.log('[StorageManagement] Compressed activity:', activity.id, 'freed', this.formatBytes(bytesFreed));
    return { bytesFreed };
  }

  /**
   * Decompress a summary
   * Requirement 6.4: Decompress on retrieval
   */
  decompressSummary(summary) {
    if (!summary.compressed) {
      return summary;
    }

    return {
      ...summary,
      text: this.simpleDecompress(summary.text),
      compressed: false
    };
  }

  /**
   * Simple compression (placeholder for real gzip)
   */
  simpleCompress(text) {
    // In production, use pako.gzip or similar
    // For now, use base64 encoding as placeholder
    try {
      return btoa(encodeURIComponent(text));
    } catch (err) {
      console.error('[StorageManagement] Compression error:', err);
      return text;
    }
  }

  /**
   * Simple decompression (placeholder for real gzip)
   */
  simpleDecompress(compressed) {
    // In production, use pako.ungzip or similar
    try {
      return decodeURIComponent(atob(compressed));
    } catch (err) {
      console.error('[StorageManagement] Decompression error:', err);
      return compressed;
    }
  }

  /**
   * Archive old summaries
   * Requirement 6.4: Move old summaries to archive table
   */
  async archiveOldSummaries() {
    console.log('[StorageManagement] Archiving old summaries');

    const cutoffDate = Date.now() - this.archivalAge;
    
    try {
      // Get very old summaries
      const activities = await this.databaseManager.getActivitiesBefore(cutoffDate);
      const toArchive = activities.filter(a => !a.archived);

      console.log('[StorageManagement] Found', toArchive.length, 'summaries to archive');

      let count = 0;
      let bytesFreed = 0;

      for (const activity of toArchive) {
        try {
          const archived = await this.archiveActivity(activity);
          bytesFreed += archived.bytesFreed;
          count++;
        } catch (err) {
          console.error('[StorageManagement] Error archiving activity:', activity.id, err);
        }
      }

      console.log('[StorageManagement] Archived', count, 'summaries, freed', this.formatBytes(bytesFreed));
      return { count, bytesFreed };
    } catch (err) {
      console.error('[StorageManagement] Error archiving summaries:', err);
      throw err;
    }
  }

  /**
   * Archive a single activity
   * Requirement 6.4: Move to archive table, allow restore
   */
  async archiveActivity(activity) {
    const originalSize = this.calculateSize(activity);

    // Create archive record
    const archiveRecord = {
      ...activity,
      archived: true,
      archivedAt: Date.now()
    };

    // Save to archive table
    await this.databaseManager.saveToArchive(archiveRecord);

    // Remove from main table
    await this.databaseManager.deleteActivity(activity.id);

    const bytesFreed = originalSize;

    console.log('[StorageManagement] Archived activity:', activity.id);
    return { bytesFreed };
  }

  /**
   * Restore activity from archive
   * Requirement 6.4: Allow restore from archive
   */
  async restoreFromArchive(activityId) {
    console.log('[StorageManagement] Restoring activity from archive:', activityId);

    try {
      // Get from archive
      const archived = await this.databaseManager.getFromArchive(activityId);
      
      if (!archived) {
        throw new Error('Activity not found in archive: ' + activityId);
      }

      // Remove archive flags
      const restored = {
        ...archived,
        archived: false,
        archivedAt: null,
        restoredAt: Date.now()
      };

      // Save to main table
      await this.databaseManager.saveActivity(restored);

      // Remove from archive
      await this.databaseManager.deleteFromArchive(activityId);

      console.log('[StorageManagement] Restored activity:', activityId);
      return restored;
    } catch (err) {
      console.error('[StorageManagement] Error restoring activity:', err);
      throw err;
    }
  }

  /**
   * Search archived activities
   * Requirement 6.4: Implement archive search
   */
  async searchArchive(query, options = {}) {
    console.log('[StorageManagement] Searching archive:', query);

    try {
      const results = await this.databaseManager.searchArchive(query, options);
      
      // Decompress summaries if needed
      return results.map(activity => ({
        ...activity,
        summary: this.decompressSummary(activity.summary)
      }));
    } catch (err) {
      console.error('[StorageManagement] Error searching archive:', err);
      throw err;
    }
  }

  /**
   * Calculate size of an object in bytes
   */
  calculateSize(obj) {
    const str = JSON.stringify(obj);
    return new Blob([str]).size;
  }

  /**
   * Format bytes to human-readable string
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  }

  /**
   * Get storage statistics
   */
  async getStorageStats() {
    try {
      const estimate = await navigator.storage.estimate();
      const activities = await this.databaseManager.getAllActivities();
      const archived = await this.databaseManager.getArchivedCount();
      
      const compressed = activities.filter(a => a.summary?.compressed).length;
      const uncompressed = activities.filter(a => !a.summary?.compressed).length;

      return {
        usage: estimate.usage || 0,
        quota: estimate.quota || 0,
        percentage: estimate.quota > 0 ? (estimate.usage / estimate.quota) : 0,
        activities: {
          total: activities.length,
          compressed,
          uncompressed,
          archived
        },
        lastCheck: this.lastCheck,
        isMonitoring: this.isMonitoring
      };
    } catch (err) {
      console.error('[StorageManagement] Error getting storage stats:', err);
      throw err;
    }
  }

  /**
   * Set configuration
   */
  setConfig(config) {
    if (config.quotaThreshold !== undefined) {
      this.quotaThreshold = config.quotaThreshold;
    }
    if (config.compressionAge !== undefined) {
      this.compressionAge = config.compressionAge;
    }
    if (config.archivalAge !== undefined) {
      this.archivalAge = config.archivalAge;
    }
    if (config.checkInterval !== undefined) {
      this.checkInterval = config.checkInterval;
      
      // Restart monitoring with new interval
      if (this.isMonitoring) {
        this.stopMonitoring();
        this.startMonitoring();
      }
    }

    console.log('[StorageManagement] Configuration updated:', {
      quotaThreshold: this.quotaThreshold,
      compressionAge: this.compressionAge,
      archivalAge: this.archivalAge,
      checkInterval: this.checkInterval
    });
  }
}

// Export for use in extension
if (typeof module !== 'undefined' && module.exports) {
  module.exports = StorageManagementService;
}
