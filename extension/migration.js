// Database Migration Utilities

class MigrationManager {
  constructor(db) {
    this.db = db;
  }

  /**
   * Migrate existing seeds to enhanced format
   * @returns {Promise<{migrated: number, failed: number}>}
   */
  async migrateExistingSeeds() {
    console.log('[Migration] Starting seed migration...');
    
    try {
      // Get existing seeds from chrome.storage
      const { odlagnaSeeds } = await chrome.storage.local.get(['odlagnaSeeds']);
      
      if (!odlagnaSeeds || odlagnaSeeds.length === 0) {
        console.log('[Migration] No existing seeds to migrate');
        return { migrated: 0, failed: 0 };
      }

      let migrated = 0;
      let failed = 0;

      for (const oldSeed of odlagnaSeeds) {
        try {
          const enhancedSeed = this.convertToEnhancedSeed(oldSeed);
          await this.db.saveSeed(enhancedSeed);
          migrated++;
        } catch (err) {
          console.error('[Migration] Failed to migrate seed:', oldSeed.url, err);
          failed++;
        }
      }

      console.log(`[Migration] Completed: ${migrated} migrated, ${failed} failed`);
      
      // Backup old seeds before clearing
      await chrome.storage.local.set({ 
        odlagnaSeedsBackup: odlagnaSeeds,
        migrationDate: Date.now()
      });

      return { migrated, failed };
    } catch (err) {
      console.error('[Migration] Migration failed:', err);
      throw err;
    }
  }

  /**
   * Convert old seed format to enhanced format
   * @param {Object} oldSeed
   * @returns {EnhancedSeed}
   */
  convertToEnhancedSeed(oldSeed) {
    const url = new URL(oldSeed.url);
    
    return {
      url: oldSeed.url,
      title: oldSeed.title || url.hostname,
      timestamp: oldSeed.timestamp || Date.now(),
      tag: oldSeed.tag || '',
      
      screenshot: {
        id: null,
        thumbnail: null,
        fullSize: null,
        ipfsHash: oldSeed.ipfsHash || null
      },
      
      content: {
        text: '',
        summary: '',
        entities: [],
        contentType: 'other',
        wordCount: 0
      },
      
      embeddings: {
        title: [],
        content: [],
        combined: []
      },
      
      metadata: {
        domain: url.hostname,
        author: null,
        publishDate: null,
        readingTime: null,
        language: 'en'
      },
      
      media: [],
      
      interactions: {
        viewCount: 0,
        lastViewed: oldSeed.timestamp || Date.now(),
        timeSpent: 0,
        scrollDepth: 0
      }
    };
  }

  /**
   * Check if migration is needed
   * @returns {Promise<boolean>}
   */
  async needsMigration() {
    try {
      const { odlagnaSeeds, migrationDate } = await chrome.storage.local.get(['odlagnaSeeds', 'migrationDate']);
      
      // If we have old seeds and no migration date, we need to migrate
      return !!(odlagnaSeeds && odlagnaSeeds.length > 0 && !migrationDate);
    } catch (err) {
      console.error('[Migration] Error checking migration status:', err);
      return false;
    }
  }

  /**
   * Rollback migration (restore from backup)
   * @returns {Promise<boolean>}
   */
  async rollback() {
    try {
      const { odlagnaSeedsBackup } = await chrome.storage.local.get(['odlagnaSeedsBackup']);
      
      if (!odlagnaSeedsBackup) {
        console.warn('[Migration] No backup found for rollback');
        return false;
      }

      await chrome.storage.local.set({ 
        odlagnaSeeds: odlagnaSeedsBackup,
        migrationDate: null
      });

      console.log('[Migration] Rollback completed');
      return true;
    } catch (err) {
      console.error('[Migration] Rollback failed:', err);
      return false;
    }
  }

  /**
   * Verify migration integrity
   * @returns {Promise<{valid: boolean, issues: string[]}>}
   */
  async verifyMigration() {
    const issues = [];
    
    try {
      const seeds = await this.db.getAllSeeds();
      const { odlagnaSeeds } = await chrome.storage.local.get(['odlagnaSeeds']);
      
      if (odlagnaSeeds && seeds.length !== odlagnaSeeds.length) {
        issues.push(`Seed count mismatch: ${seeds.length} in DB vs ${odlagnaSeeds.length} in storage`);
      }

      // Check for required fields
      for (const seed of seeds) {
        if (!seed.url || !seed.title || !seed.timestamp) {
          issues.push(`Seed ${seed.id} missing required fields`);
        }
      }

      const valid = issues.length === 0;
      console.log(`[Migration] Verification ${valid ? 'passed' : 'failed'}:`, issues);
      
      return { valid, issues };
    } catch (err) {
      console.error('[Migration] Verification failed:', err);
      return { valid: false, issues: [err.message] };
    }
  }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.MigrationManager = MigrationManager;
}
