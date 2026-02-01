// Offline Sync Service for Od Lagna
// Implements local-first architecture with offline queue for blockchain/IPFS uploads

class OfflineSyncService {
  constructor() {
    this.syncQueue = [];
    this.isOnline = navigator.onLine;
    this.isProcessing = false;
    this.maxRetries = 5;
    this.retryDelay = 5000; // 5 seconds
    this.db = null;
    this.blockchainService = null;
    this.ipfsService = null;
    
    // Sync status
    this.status = {
      online: this.isOnline,
      queueSize: 0,
      processing: false,
      lastSync: null,
      failedItems: 0
    };
  }

  /**
   * Initialize the offline sync service
   * @param {DatabaseManager} db - Database manager instance
   * @param {BlockchainService} blockchainService - Blockchain service instance
   * @param {IPFSService} ipfsService - IPFS service instance
   */
  async initialize(db, blockchainService, ipfsService) {
    console.log('[OfflineSync] Initializing...');
    
    this.db = db;
    this.blockchainService = blockchainService;
    this.ipfsService = ipfsService;
    
    // Load persisted queue from IndexedDB
    await this.loadQueue();
    
    // Setup online/offline listeners
    this.setupNetworkListeners();
    
    // Process queue if online
    if (this.isOnline) {
      this.processQueue();
    }
    
    console.log('[OfflineSync] Initialized with queue size:', this.syncQueue.length);
  }

  /**
   * Setup network status listeners
   */
  setupNetworkListeners() {
    // Check if we're in a browser context (has window) or service worker context
    const globalScope = typeof window !== 'undefined' ? window : self;
    
    if (typeof window !== 'undefined') {
      // Browser context - use window events
      window.addEventListener('online', () => {
        console.log('[OfflineSync] Network connection restored');
        this.isOnline = true;
        this.status.online = true;
        this.updateStatus();
        
        // Process queue when coming back online
        this.processQueue();
      });

      window.addEventListener('offline', () => {
        console.log('[OfflineSync] Network connection lost');
        this.isOnline = false;
        this.status.online = false;
        this.updateStatus();
      });
    } else {
      // Service worker context - network status is always online for service workers
      // They can make fetch requests regardless
      console.log('[OfflineSync] Running in service worker context - network listeners not needed');
      this.isOnline = true;
      this.status.online = true;
    }
  }

  /**
   * Load sync queue from IndexedDB
   */
  async loadQueue() {
    try {
      if (!this.db || !this.db.getSetting) {
        throw new Error('Database not initialized. Cannot load sync queue.');
      }
      const queueData = await this.db.getSetting('syncQueue');
      if (queueData && Array.isArray(queueData)) {
        this.syncQueue = queueData;
        this.status.queueSize = this.syncQueue.length;
        console.log('[OfflineSync] Loaded queue from storage:', this.syncQueue.length, 'items');
      }
    } catch (err) {
      console.error('[OfflineSync] Failed to load queue:', err);
      console.warn('[OfflineSync] Starting with empty queue');
      this.syncQueue = [];
    }
  }

  /**
   * Persist sync queue to IndexedDB
   */
  async saveQueue() {
    try {
      await this.db.saveSetting('syncQueue', this.syncQueue);
      this.status.queueSize = this.syncQueue.length;
      this.updateStatus();
    } catch (err) {
      console.error('[OfflineSync] Failed to save queue:', err);
    }
  }

  /**
   * Queue a blockchain upload (local-first approach)
   * @param {string} type - Upload type: 'seed', 'screenshot', 'update', 'delete'
   * @param {Object} data - Data to upload
   * @returns {Promise<string>} Queue item ID
   */
  async queueUpload(type, data) {
    const queueItem = {
      id: `${type}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type,
      data,
      timestamp: Date.now(),
      retries: 0,
      status: 'pending',
      error: null
    };

    this.syncQueue.push(queueItem);
    await this.saveQueue();
    
    console.log('[OfflineSync] Queued upload:', queueItem.id, 'Type:', type);

    // Process immediately if online
    if (this.isOnline && !this.isProcessing) {
      this.processQueue();
    }

    return queueItem.id;
  }

  /**
   * Process the sync queue
   */
  async processQueue() {
    if (this.isProcessing || this.syncQueue.length === 0) {
      return;
    }

    if (!this.isOnline) {
      console.log('[OfflineSync] Offline - queue processing deferred');
      return;
    }

    this.isProcessing = true;
    this.status.processing = true;
    this.updateStatus();

    console.log('[OfflineSync] Processing queue, size:', this.syncQueue.length);

    // Process items one by one
    while (this.syncQueue.length > 0 && this.isOnline) {
      const item = this.syncQueue[0];
      
      try {
        await this.processQueueItem(item);
        
        // Remove successfully processed item
        this.syncQueue.shift();
        await this.saveQueue();
        
        console.log('[OfflineSync] Successfully processed:', item.id);
        
      } catch (err) {
        console.error('[OfflineSync] Failed to process:', item.id, err);
        
        item.retries++;
        item.error = err.message;
        item.lastAttempt = Date.now();
        
        if (item.retries >= this.maxRetries) {
          console.error('[OfflineSync] Max retries reached for:', item.id);
          item.status = 'failed';
          this.status.failedItems++;
          
          // Move to failed items (keep for manual retry)
          this.syncQueue.shift();
          await this.saveFailedItem(item);
        } else {
          // Move to end of queue for retry
          this.syncQueue.push(this.syncQueue.shift());
          
          // Wait before next attempt
          await new Promise(resolve => setTimeout(resolve, this.retryDelay));
        }
        
        await this.saveQueue();
      }
    }

    this.isProcessing = false;
    this.status.processing = false;
    this.status.lastSync = Date.now();
    this.updateStatus();

    console.log('[OfflineSync] Queue processing complete');
  }

  /**
   * Process a single queue item
   * @param {Object} item - Queue item
   */
  async processQueueItem(item) {
    console.log('[OfflineSync] Processing item:', item.id, 'Type:', item.type);

    switch (item.type) {
      case 'seed':
        await this.uploadSeedToBlockchain(item.data);
        break;
        
      case 'screenshot':
        await this.uploadScreenshotToIPFS(item.data);
        break;
        
      case 'update':
        await this.updateSeedOnBlockchain(item.data);
        break;
        
      case 'delete':
        await this.deleteSeedFromBlockchain(item.data);
        break;
        
      default:
        throw new Error(`Unknown queue item type: ${item.type}`);
    }
  }

  /**
   * Upload seed to blockchain
   * @param {Object} data - Seed data
   */
  async uploadSeedToBlockchain(data) {
    const { seedId, url, title, tag, ipfsHash, isPrivate } = data;
    
    // Check if blockchain is enabled
    const settings = await this.db.getSetting('blockchainEnabled');
    if (!settings) {
      console.log('[OfflineSync] Blockchain disabled, skipping upload');
      return;
    }

    // Initialize blockchain if needed
    if (!this.blockchainService.initialized) {
      await this.blockchainService.initialize();
    }

    // Upload to blockchain
    const success = await this.blockchainService.addSeed(
      url,
      title,
      tag || '',
      ipfsHash || '',
      isPrivate || false
    );

    if (!success) {
      throw new Error('Blockchain upload failed');
    }

    // Update local seed with sync status
    const seed = await this.db.getSeed(seedId);
    if (seed) {
      seed.synced = true;
      seed.syncedAt = Date.now();
      await this.db.saveSeed(seed);
    }

    console.log('[OfflineSync] Seed uploaded to blockchain:', seedId);
  }

  /**
   * Upload screenshot to IPFS
   * @param {Object} data - Screenshot data
   */
  async uploadScreenshotToIPFS(data) {
    const { seedId, blob } = data;

    // Check if IPFS is available
    const ipfsAvailable = await this.ipfsService.isAvailable();
    if (!ipfsAvailable) {
      throw new Error('IPFS service not available');
    }

    // Upload to IPFS
    const hash = await this.ipfsService.uploadScreenshot(blob, seedId);

    // Update seed with IPFS hash
    const seed = await this.db.getSeed(seedId);
    if (seed && seed.screenshot) {
      seed.screenshot.ipfsHash = hash;
      await this.db.saveSeed(seed);
    }

    console.log('[OfflineSync] Screenshot uploaded to IPFS:', seedId, hash);
  }

  /**
   * Update seed on blockchain
   * @param {Object} data - Update data
   */
  async updateSeedOnBlockchain(data) {
    const { seedId, blockchainId, url, title, tag, ipfsHash } = data;

    if (!this.blockchainService.initialized) {
      await this.blockchainService.initialize();
    }

    const success = await this.blockchainService.updateSeed(
      blockchainId,
      url,
      title,
      tag || '',
      ipfsHash || ''
    );

    if (!success) {
      throw new Error('Blockchain update failed');
    }

    console.log('[OfflineSync] Seed updated on blockchain:', seedId);
  }

  /**
   * Delete seed from blockchain
   * @param {Object} data - Delete data
   */
  async deleteSeedFromBlockchain(data) {
    const { blockchainId } = data;

    if (!this.blockchainService.initialized) {
      await this.blockchainService.initialize();
    }

    const success = await this.blockchainService.deleteSeed(blockchainId);

    if (!success) {
      throw new Error('Blockchain delete failed');
    }

    console.log('[OfflineSync] Seed deleted from blockchain:', blockchainId);
  }

  /**
   * Save failed item for manual retry
   * @param {Object} item - Failed queue item
   */
  async saveFailedItem(item) {
    try {
      let failedItems = await this.db.getSetting('failedSyncItems') || [];
      failedItems.push(item);
      
      // Keep only last 100 failed items
      if (failedItems.length > 100) {
        failedItems = failedItems.slice(-100);
      }
      
      await this.db.saveSetting('failedSyncItems', failedItems);
    } catch (err) {
      console.error('[OfflineSync] Failed to save failed item:', err);
    }
  }

  /**
   * Get failed items
   * @returns {Promise<Array>} Failed items
   */
  async getFailedItems() {
    try {
      return await this.db.getSetting('failedSyncItems') || [];
    } catch (err) {
      console.error('[OfflineSync] Failed to get failed items:', err);
      return [];
    }
  }

  /**
   * Retry failed items
   */
  async retryFailedItems() {
    const failedItems = await this.getFailedItems();
    
    if (failedItems.length === 0) {
      console.log('[OfflineSync] No failed items to retry');
      return;
    }

    console.log('[OfflineSync] Retrying', failedItems.length, 'failed items');

    // Reset retry count and add back to queue
    failedItems.forEach(item => {
      item.retries = 0;
      item.status = 'pending';
      item.error = null;
      this.syncQueue.push(item);
    });

    // Clear failed items
    await this.db.saveSetting('failedSyncItems', []);
    this.status.failedItems = 0;

    await this.saveQueue();

    // Process queue
    if (this.isOnline) {
      this.processQueue();
    }
  }

  /**
   * Clear sync queue
   */
  async clearQueue() {
    this.syncQueue = [];
    await this.saveQueue();
    console.log('[OfflineSync] Queue cleared');
  }

  /**
   * Get sync status
   * @returns {Object} Sync status
   */
  getStatus() {
    return {
      ...this.status,
      queueSize: this.syncQueue.length
    };
  }

  /**
   * Update status and notify listeners
   */
  updateStatus() {
    // Broadcast status update to popup/UI
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.sendMessage({
        type: 'SYNC_STATUS_UPDATE',
        status: this.getStatus()
      }).catch(() => {
        // Ignore errors if popup is not open
      });
    }

    // Store status in local storage for UI access
    if (this.db) {
      this.db.saveSetting('syncStatus', this.getStatus()).catch(err => {
        console.error('[OfflineSync] Failed to save status:', err);
      });
    }
  }

  /**
   * Check if Chrome AI is available for offline use
   * @returns {Promise<boolean>}
   */
  async isChromeAIAvailable() {
    try {
      if (typeof window !== 'undefined' && window.ai) {
        const capabilities = await window.ai.languageModel.capabilities();
        return capabilities.available === 'readily';
      }
      return false;
    } catch (err) {
      console.warn('[OfflineSync] Chrome AI not available:', err);
      return false;
    }
  }

  /**
   * Ensure local-first data storage
   * This method validates that all data is stored locally before any cloud sync
   * @param {Object} seed - Seed to validate
   * @returns {Promise<boolean>}
   */
  async ensureLocalStorage(seed) {
    try {
      // Verify seed is in IndexedDB
      const storedSeed = await this.db.getSeed(seed.id);
      if (!storedSeed) {
        console.error('[OfflineSync] Seed not found in local storage:', seed.id);
        return false;
      }

      // Verify screenshot is stored locally if present
      if (seed.screenshot && seed.screenshot.id) {
        const screenshot = await this.db.getScreenshot(seed.screenshot.id);
        if (!screenshot) {
          console.error('[OfflineSync] Screenshot not found in local storage:', seed.screenshot.id);
          return false;
        }
      }

      // Verify embedding is stored locally if present
      if (seed.embeddings) {
        const embedding = await this.db.getEmbedding(seed.id);
        if (!embedding) {
          console.error('[OfflineSync] Embedding not found in local storage:', seed.id);
          return false;
        }
      }

      console.log('[OfflineSync] Local storage verified for seed:', seed.id);
      return true;
    } catch (err) {
      console.error('[OfflineSync] Failed to verify local storage:', err);
      return false;
    }
  }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.OfflineSyncService = new OfflineSyncService();
} else if (typeof self !== 'undefined') {
  self.OfflineSyncService = new OfflineSyncService();
}
