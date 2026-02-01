// Screenshot Service for Od Lagna

class ScreenshotService {
  constructor(db) {
    this.db = db;
    this.maxSize = 500 * 1024; // 500KB
    this.thumbnailWidth = 200;
    this.thumbnailHeight = 150;
    this.compressionQuality = 0.7;
    this.maxRetries = 3;
  }

  /**
   * Capture screenshot of active tab
   * @param {number} tabId - Tab ID to capture
   * @returns {Promise<{dataUrl: string, blob: Blob, size: number}>}
   */
  async captureTab(tabId) {
    console.log('[Screenshot] Capturing tab:', tabId);
    
    let retries = 0;
    let lastError = null;

    while (retries < this.maxRetries) {
      try {
        // Capture visible tab
        const dataUrl = await chrome.tabs.captureVisibleTab(null, {
          format: 'png'
        });

        console.log('[Screenshot] Captured, size:', dataUrl.length);

        // Convert to blob
        const blob = await this.dataUrlToBlob(dataUrl);
        
        // Check if compression needed
        if (blob.size > this.maxSize) {
          console.log('[Screenshot] Compressing from', blob.size, 'to target', this.maxSize);
          const compressed = await this.compressImage(dataUrl, this.maxSize);
          return {
            dataUrl: await this.blobToDataUrl(compressed),
            blob: compressed,
            size: compressed.size
          };
        }

        return {
          dataUrl,
          blob,
          size: blob.size
        };
      } catch (err) {
        lastError = err;
        retries++;
        console.warn(`[Screenshot] Capture attempt ${retries} failed:`, err.message);
        
        if (retries < this.maxRetries) {
          // Wait before retry with exponential backoff
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, retries) * 100));
        }
      }
    }

    // All retries failed
    console.error('[Screenshot] All capture attempts failed:', lastError);
    throw new Error(`Screenshot capture failed after ${this.maxRetries} attempts: ${lastError.message}`);
  }

  /**
   * Compress image to target size
   * @param {string} dataUrl - Image data URL
   * @param {number} maxSize - Maximum size in bytes
   * @returns {Promise<Blob>}
   */
  async compressImage(dataUrl, maxSize) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        // Set canvas size to image size
        canvas.width = img.width;
        canvas.height = img.height;
        
        // Draw image
        ctx.drawImage(img, 0, 0);
        
        // Try different quality levels to hit target size
        let quality = this.compressionQuality;
        let attempts = 0;
        const maxAttempts = 10;
        
        const tryCompress = () => {
          canvas.toBlob((blob) => {
            if (!blob) {
              reject(new Error('Failed to create blob'));
              return;
            }

            console.log(`[Screenshot] Compression attempt ${attempts + 1}: quality=${quality.toFixed(2)}, size=${blob.size}`);

            if (blob.size <= maxSize || attempts >= maxAttempts) {
              resolve(blob);
            } else {
              // Reduce quality and try again
              quality *= 0.9;
              attempts++;
              tryCompress();
            }
          }, 'image/jpeg', quality);
        };
        
        tryCompress();
      };
      
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = dataUrl;
    });
  }

  /**
   * Generate thumbnail from image
   * @param {string} dataUrl - Image data URL
   * @returns {Promise<string>} Thumbnail data URL
   */
  async generateThumbnail(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        // Calculate dimensions maintaining aspect ratio
        const aspectRatio = img.width / img.height;
        let width = this.thumbnailWidth;
        let height = this.thumbnailHeight;
        
        if (aspectRatio > width / height) {
          height = width / aspectRatio;
        } else {
          width = height * aspectRatio;
        }
        
        canvas.width = width;
        canvas.height = height;
        
        // Draw scaled image
        ctx.drawImage(img, 0, 0, width, height);
        
        // Convert to data URL
        const thumbnailUrl = canvas.toDataURL('image/jpeg', 0.8);
        resolve(thumbnailUrl);
      };
      
      img.onerror = () => reject(new Error('Failed to load image for thumbnail'));
      img.src = dataUrl;
    });
  }

  /**
   * Capture and store screenshot for seed
   * @param {number} tabId - Tab ID
   * @param {string} seedId - Seed ID
   * @param {boolean} uploadToIPFS - Whether to upload to IPFS
   * @returns {Promise<{thumbnail: string, fullSizeId: string, ipfsHash: string}>}
   */
  async captureAndStore(tabId, seedId, uploadToIPFS = false) {
    try {
      // Capture screenshot
      const { dataUrl, blob } = await this.captureTab(tabId);
      
      // Generate thumbnail
      const thumbnail = await this.generateThumbnail(dataUrl);
      
      // Store in database
      await this.db.saveScreenshot(seedId, blob, thumbnail);
      
      console.log('[Screenshot] Stored for seed:', seedId);
      
      // Queue for IPFS upload if enabled
      let ipfsHash = null;
      if (uploadToIPFS && window.IPFSService) {
        try {
          await window.IPFSService.queueUpload(blob, seedId);
          console.log('[Screenshot] Queued for IPFS upload');
        } catch (ipfsErr) {
          console.warn('[Screenshot] IPFS queue failed:', ipfsErr);
        }
      }
      
      return {
        thumbnail,
        fullSizeId: seedId,
        ipfsHash
      };
    } catch (err) {
      console.error('[Screenshot] Failed to capture and store:', err);
      
      // Return fallback
      return {
        thumbnail: await this.getFallbackIcon(tabId),
        fullSizeId: null,
        ipfsHash: null
      };
    }
  }

  /**
   * Get fallback icon (favicon) if screenshot fails
   * @param {number} tabId - Tab ID
   * @returns {Promise<string>} Favicon data URL
   */
  async getFallbackIcon(tabId) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.favIconUrl && !tab.favIconUrl.startsWith('chrome://')) {
        return tab.favIconUrl;
      }
    } catch (err) {
      console.warn('[Screenshot] Failed to get favicon:', err);
    }
    
    // Return default icon
    return 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150" viewBox="0 0 200 150"><rect fill="%23667eea" width="200" height="150"/><text x="50%" y="50%" text-anchor="middle" dy=".3em" fill="white" font-size="48">📄</text></svg>';
  }

  /**
   * Get screenshot from database (with performance service integration)
   * @param {string} seedId - Seed ID
   * @returns {Promise<{fullSize: Blob, thumbnail: string}>}
   */
  async getScreenshot(seedId) {
    try {
      // Use performance service if available for caching
      if (window.PerformanceService) {
        return await window.PerformanceService.loadScreenshot(seedId);
      }
      
      return await this.db.getScreenshot(seedId);
    } catch (err) {
      console.error('[Screenshot] Failed to retrieve:', err);
      return null;
    }
  }

  /**
   * Delete screenshot
   * @param {string} seedId - Seed ID
   * @returns {Promise<void>}
   */
  async deleteScreenshot(seedId) {
    try {
      const dbInstance = await this.db.init();
      return new Promise((resolve, reject) => {
        const transaction = dbInstance.transaction(['screenshots'], 'readwrite');
        const store = transaction.objectStore('screenshots');
        const request = store.delete(seedId);
        
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (err) {
      console.error('[Screenshot] Failed to delete:', err);
    }
  }

  /**
   * Cleanup old screenshots
   * @param {number} keepCount - Number of screenshots to keep
   * @returns {Promise<number>} Number deleted
   */
  async cleanup(keepCount = 1000) {
    try {
      const deleted = await this.db.cleanupScreenshots(keepCount);
      console.log(`[Screenshot] Cleanup complete: ${deleted} deleted`);
      return deleted;
    } catch (err) {
      console.error('[Screenshot] Cleanup failed:', err);
      return 0;
    }
  }

  /**
   * Convert data URL to Blob
   * @param {string} dataUrl - Data URL
   * @returns {Promise<Blob>}
   */
  async dataUrlToBlob(dataUrl) {
    const response = await fetch(dataUrl);
    return await response.blob();
  }

  /**
   * Convert Blob to data URL
   * @param {Blob} blob - Blob
   * @returns {Promise<string>}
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
   * Get storage usage statistics
   * @returns {Promise<{count: number, totalSize: number}>}
   */
  async getStorageStats() {
    try {
      const dbInstance = await this.db.init();
      return new Promise((resolve, reject) => {
        const transaction = dbInstance.transaction(['screenshots'], 'readonly');
        const store = transaction.objectStore('screenshots');
        const request = store.getAll();
        
        request.onsuccess = () => {
          const screenshots = request.result;
          const totalSize = screenshots.reduce((sum, s) => sum + (s.fullSize?.size || 0), 0);
          resolve({
            count: screenshots.length,
            totalSize
          });
        };
        request.onerror = () => reject(request.error);
      });
    } catch (err) {
      console.error('[Screenshot] Failed to get stats:', err);
      return { count: 0, totalSize: 0 };
    }
  }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.ScreenshotService = ScreenshotService;
}
