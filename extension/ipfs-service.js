// IPFS Service for Od Lagna

class IPFSService {
  constructor() {
    this.uploadQueue = [];
    this.isProcessing = false;
    this.maxRetries = 3;
    // Using public IPFS gateway - can be configured
    this.apiEndpoint = 'https://ipfs.infura.io:5001/api/v0';
    this.gatewayUrl = 'https://ipfs.io/ipfs/';
  }

  /**
   * Upload screenshot to IPFS
   * @param {Blob} blob - Screenshot blob
   * @param {string} seedId - Seed ID for tracking
   * @returns {Promise<string>} IPFS hash
   */
  async uploadScreenshot(blob, seedId) {
    console.log('[IPFS] Uploading screenshot for seed:', seedId);
    
    try {
      const formData = new FormData();
      formData.append('file', blob, `screenshot-${seedId}.jpg`);

      const response = await fetch(`${this.apiEndpoint}/add`, {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error(`IPFS upload failed: ${response.statusText}`);
      }

      const result = await response.json();
      const hash = result.Hash;
      
      console.log('[IPFS] Upload successful:', hash);
      return hash;
    } catch (err) {
      console.error('[IPFS] Upload failed:', err);
      throw err;
    }
  }

  /**
   * Queue screenshot for IPFS upload
   * @param {Blob} blob - Screenshot blob
   * @param {string} seedId - Seed ID
   * @returns {Promise<void>}
   */
  async queueUpload(blob, seedId) {
    this.uploadQueue.push({ blob, seedId, retries: 0 });
    console.log('[IPFS] Queued upload for seed:', seedId, 'Queue size:', this.uploadQueue.length);
    
    // Start processing if not already running
    if (!this.isProcessing) {
      this.processQueue();
    }
  }

  /**
   * Process upload queue
   * @returns {Promise<void>}
   */
  async processQueue() {
    if (this.isProcessing || this.uploadQueue.length === 0) {
      return;
    }

    this.isProcessing = true;
    console.log('[IPFS] Processing queue, size:', this.uploadQueue.length);

    while (this.uploadQueue.length > 0) {
      const item = this.uploadQueue[0];
      
      try {
        const hash = await this.uploadScreenshot(item.blob, item.seedId);
        
        // Update seed with IPFS hash
        await this.updateSeedWithHash(item.seedId, hash);
        
        // Remove from queue
        this.uploadQueue.shift();
        
        console.log('[IPFS] Successfully processed:', item.seedId);
      } catch (err) {
        console.error('[IPFS] Failed to process:', item.seedId, err);
        
        item.retries++;
        
        if (item.retries >= this.maxRetries) {
          console.error('[IPFS] Max retries reached for:', item.seedId);
          this.uploadQueue.shift(); // Remove failed item
        } else {
          // Move to end of queue for retry
          this.uploadQueue.push(this.uploadQueue.shift());
          // Wait before next attempt
          await new Promise(resolve => setTimeout(resolve, 5000));
        }
      }
    }

    this.isProcessing = false;
    console.log('[IPFS] Queue processing complete');
  }

  /**
   * Update seed with IPFS hash
   * @param {string} seedId - Seed ID
   * @param {string} hash - IPFS hash
   * @returns {Promise<void>}
   */
  async updateSeedWithHash(seedId, hash) {
    try {
      const db = window.DatabaseManager;
      const seed = await db.getSeed(seedId);
      
      if (seed) {
        seed.screenshot.ipfsHash = hash;
        await db.saveSeed(seed);
        console.log('[IPFS] Updated seed with hash:', seedId, hash);
      }
    } catch (err) {
      console.error('[IPFS] Failed to update seed:', err);
    }
  }

  /**
   * Get IPFS gateway URL for hash
   * @param {string} hash - IPFS hash
   * @returns {string} Gateway URL
   */
  getGatewayUrl(hash) {
    return `${this.gatewayUrl}${hash}`;
  }

  /**
   * Check if IPFS is available
   * @returns {Promise<boolean>}
   */
  async isAvailable() {
    try {
      const response = await fetch(`${this.apiEndpoint}/version`, {
        method: 'POST'
      });
      return response.ok;
    } catch (err) {
      console.warn('[IPFS] Service not available:', err);
      return false;
    }
  }

  /**
   * Get queue status
   * @returns {{pending: number, processing: boolean}}
   */
  getQueueStatus() {
    return {
      pending: this.uploadQueue.length,
      processing: this.isProcessing
    };
  }

  /**
   * Clear upload queue
   */
  clearQueue() {
    this.uploadQueue = [];
    console.log('[IPFS] Queue cleared');
  }

  /**
   * Retry failed uploads
   * @returns {Promise<void>}
   */
  async retryFailed() {
    // Reset retry counts
    this.uploadQueue.forEach(item => item.retries = 0);
    
    if (!this.isProcessing) {
      await this.processQueue();
    }
  }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.IPFSService = new IPFSService();
} else if (typeof self !== 'undefined') {
  self.IPFSService = new IPFSService();
}
