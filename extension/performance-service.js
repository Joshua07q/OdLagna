// Performance Service for Od Lagna
// Handles lazy loading, caching, batching, and Web Workers

class PerformanceService {
  constructor(db) {
    this.db = db;
    
    // Cache configuration
    this.cache = {
      screenshots: new Map(), // LRU cache for screenshots
      embeddings: new Map(),
      searchResults: new Map(),
      maxScreenshots: 50,
      maxEmbeddings: 100,
      maxSearchResults: 20,
      searchTTL: 5 * 60 * 1000 // 5 minutes
    };
    
    // Batch processing queues
    this.queues = {
      embeddings: [],
      screenshots: [],
      processing: false
    };
    
    // Web Worker for heavy computation
    this.worker = null;
    
    // Performance metrics
    this.metrics = {
      cacheHits: 0,
      cacheMisses: 0,
      avgLoadTime: 0,
      totalRequests: 0
    };
  }

  /**
   * Initialize performance service
   */
  async init() {
    console.log('[Performance] Service initialized');
    
    // Initialize Web Worker if available
    this.initWorker();
    
    // Start batch processor
    this.startBatchProcessor();
  }

  /**
   * Initialize Web Worker for heavy computation
   */
  initWorker() {
    try {
      // Create inline worker for embedding generation
      const workerCode = `
        self.onmessage = async function(e) {
          const { type, data, id } = e.data;
          
          try {
            if (type === 'generateEmbedding') {
              // Simulate embedding generation (replace with actual logic)
              const result = await processEmbedding(data);
              self.postMessage({ type: 'success', id, result });
            } else if (type === 'compressImage') {
              const result = await compressImage(data);
              self.postMessage({ type: 'success', id, result });
            }
          } catch (err) {
            self.postMessage({ type: 'error', id, error: err.message });
          }
        };
        
        async function processEmbedding(text) {
          // Placeholder for actual embedding logic
          // In production, this would call the embedding API
          return new Array(768).fill(0).map(() => Math.random());
        }
        
        async function compressImage(imageData) {
          // Placeholder for image compression
          return imageData;
        }
      `;
      
      // Check if URL.createObjectURL is available (not available in service workers)
      if (typeof URL === 'undefined' || !URL.createObjectURL) {
        throw new Error('URL.createObjectURL not available in this context (service worker)');
      }
      
      const blob = new Blob([workerCode], { type: 'application/javascript' });
      const workerUrl = URL.createObjectURL(blob);
      this.worker = new Worker(workerUrl);
      
      this.worker.onmessage = (e) => {
        this.handleWorkerMessage(e.data);
      };
      
      this.worker.onerror = (err) => {
        console.error('[Performance] Worker error:', err);
      };
      
      console.log('[Performance] Web Worker initialized');
    } catch (err) {
      console.warn('[Performance] Web Worker not available:', err.message);
      console.warn('[Performance] Performance optimizations will run on main thread');
    }
  }

  /**
   * Handle worker message
   */
  handleWorkerMessage(data) {
    const { type, id, result, error } = data;
    
    // Find and resolve pending promise
    const pending = this.pendingWorkerTasks?.get(id);
    if (pending) {
      if (type === 'success') {
        pending.resolve(result);
      } else {
        pending.reject(new Error(error));
      }
      this.pendingWorkerTasks.delete(id);
    }
  }

  /**
   * Lazy load screenshot with caching
   * @param {string} seedId - Seed ID
   * @returns {Promise<{fullSize: Blob, thumbnail: string}>}
   */
  async loadScreenshot(seedId) {
    const startTime = performance.now();
    
    // Check cache first
    if (this.cache.screenshots.has(seedId)) {
      this.metrics.cacheHits++;
      console.log('[Performance] Screenshot cache hit:', seedId);
      return this.cache.screenshots.get(seedId);
    }
    
    this.metrics.cacheMisses++;
    
    // Load from database
    try {
      const screenshot = await this.db.getScreenshot(seedId);
      
      if (screenshot) {
        // Add to cache with LRU eviction
        this.addToCache('screenshots', seedId, screenshot);
      }
      
      const loadTime = performance.now() - startTime;
      this.updateMetrics(loadTime);
      
      return screenshot;
    } catch (err) {
      console.error('[Performance] Failed to load screenshot:', err);
      return null;
    }
  }

  /**
   * Lazy load embedding with caching
   * @param {string} seedId - Seed ID
   * @returns {Promise<number[]>}
   */
  async loadEmbedding(seedId) {
    // Check cache first
    if (this.cache.embeddings.has(seedId)) {
      this.metrics.cacheHits++;
      return this.cache.embeddings.get(seedId);
    }
    
    this.metrics.cacheMisses++;
    
    // Load from database
    try {
      const embedding = await this.db.getEmbedding(seedId);
      
      if (embedding) {
        // Add to cache
        this.addToCache('embeddings', seedId, embedding);
      }
      
      return embedding;
    } catch (err) {
      console.error('[Performance] Failed to load embedding:', err);
      return null;
    }
  }

  /**
   * Add item to cache with LRU eviction
   * @param {string} cacheType - Cache type (screenshots, embeddings, searchResults)
   * @param {string} key - Cache key
   * @param {any} value - Cache value
   */
  addToCache(cacheType, key, value) {
    const cache = this.cache[cacheType];
    const maxSize = this.cache[`max${cacheType.charAt(0).toUpperCase() + cacheType.slice(1)}`];
    
    // Remove oldest if at capacity
    if (cache.size >= maxSize) {
      const firstKey = cache.keys().next().value;
      cache.delete(firstKey);
    }
    
    cache.set(key, value);
  }

  /**
   * Cache search results
   * @param {string} query - Search query
   * @param {Array} results - Search results
   */
  cacheSearchResults(query, results) {
    const cacheKey = this.getSearchCacheKey(query);
    this.cache.searchResults.set(cacheKey, {
      results,
      timestamp: Date.now()
    });
    
    // Cleanup old cache entries
    this.cleanupSearchCache();
  }

  /**
   * Get cached search results
   * @param {string} query - Search query
   * @returns {Array|null}
   */
  getCachedSearchResults(query) {
    const cacheKey = this.getSearchCacheKey(query);
    const cached = this.cache.searchResults.get(cacheKey);
    
    if (cached && (Date.now() - cached.timestamp) < this.cache.searchTTL) {
      this.metrics.cacheHits++;
      return cached.results;
    }
    
    this.metrics.cacheMisses++;
    return null;
  }

  /**
   * Get search cache key
   * @param {string} query - Search query
   * @returns {string}
   */
  getSearchCacheKey(query) {
    return query.toLowerCase().trim();
  }

  /**
   * Cleanup expired search cache entries
   */
  cleanupSearchCache() {
    const now = Date.now();
    for (const [key, value] of this.cache.searchResults.entries()) {
      if (now - value.timestamp > this.cache.searchTTL) {
        this.cache.searchResults.delete(key);
      }
    }
  }

  /**
   * Batch generate embeddings
   * @param {Array<{seedId: string, text: string}>} items - Items to process
   * @returns {Promise<void>}
   */
  async batchGenerateEmbeddings(items) {
    // Add to queue
    this.queues.embeddings.push(...items);
    
    console.log('[Performance] Added', items.length, 'items to embedding queue');
  }

  /**
   * Start batch processor
   */
  startBatchProcessor() {
    // Process embedding queue every 2 seconds
    setInterval(() => {
      if (this.queues.embeddings.length > 0 && !this.queues.processing) {
        this.processEmbeddingQueue();
      }
    }, 2000);
  }

  /**
   * Process embedding queue
   */
  async processEmbeddingQueue() {
    if (this.queues.processing || this.queues.embeddings.length === 0) {
      return;
    }
    
    this.queues.processing = true;
    
    try {
      // Process in batches of 5
      const batchSize = 5;
      const batch = this.queues.embeddings.splice(0, batchSize);
      
      console.log('[Performance] Processing embedding batch:', batch.length);
      
      // Use embedding service if available
      if (window.EmbeddingService) {
        const texts = batch.map(item => item.text);
        const embeddings = await window.EmbeddingService.batchGenerate(texts);
        
        // Save embeddings
        for (let i = 0; i < batch.length; i++) {
          const item = batch[i];
          const embedding = embeddings[i];
          
          if (embedding) {
            await this.db.saveEmbedding(item.seedId, embedding);
            
            // Add to vector search index
            if (window.VectorSearchService) {
              await window.VectorSearchService.indexSeed(
                { id: item.seedId },
                embedding
              );
            }
          }
        }
        
        console.log('[Performance] Batch processed successfully');
      }
    } catch (err) {
      console.error('[Performance] Batch processing failed:', err);
    } finally {
      this.queues.processing = false;
    }
  }

  /**
   * Preload screenshots for visible seeds
   * @param {Array<string>} seedIds - Seed IDs to preload
   */
  async preloadScreenshots(seedIds) {
    const toLoad = seedIds.filter(id => !this.cache.screenshots.has(id));
    
    if (toLoad.length === 0) {
      return;
    }
    
    console.log('[Performance] Preloading', toLoad.length, 'screenshots');
    
    // Load in parallel but limit concurrency
    const concurrency = 3;
    for (let i = 0; i < toLoad.length; i += concurrency) {
      const batch = toLoad.slice(i, i + concurrency);
      await Promise.all(batch.map(id => this.loadScreenshot(id)));
    }
  }

  /**
   * Clear cache
   * @param {string} cacheType - Cache type to clear (optional, clears all if not specified)
   */
  clearCache(cacheType) {
    if (cacheType) {
      this.cache[cacheType]?.clear();
      console.log('[Performance] Cleared', cacheType, 'cache');
    } else {
      this.cache.screenshots.clear();
      this.cache.embeddings.clear();
      this.cache.searchResults.clear();
      console.log('[Performance] Cleared all caches');
    }
  }

  /**
   * Update performance metrics
   * @param {number} loadTime - Load time in milliseconds
   */
  updateMetrics(loadTime) {
    this.metrics.totalRequests++;
    this.metrics.avgLoadTime = 
      (this.metrics.avgLoadTime * (this.metrics.totalRequests - 1) + loadTime) / 
      this.metrics.totalRequests;
  }

  /**
   * Get performance metrics
   * @returns {Object}
   */
  getMetrics() {
    return {
      ...this.metrics,
      cacheHitRate: this.metrics.totalRequests > 0 ? 
        (this.metrics.cacheHits / this.metrics.totalRequests * 100).toFixed(2) + '%' : '0%',
      cacheSize: {
        screenshots: this.cache.screenshots.size,
        embeddings: this.cache.embeddings.size,
        searchResults: this.cache.searchResults.size
      },
      queueSize: {
        embeddings: this.queues.embeddings.length
      }
    };
  }

  /**
   * Optimize database performance
   */
  async optimizeDatabase() {
    console.log('[Performance] Optimizing database...');
    
    try {
      // Compact database by removing deleted records
      // This is a placeholder - actual implementation depends on IndexedDB capabilities
      
      // Clear old cache entries
      this.cleanupSearchCache();
      
      console.log('[Performance] Database optimization complete');
    } catch (err) {
      console.error('[Performance] Database optimization failed:', err);
    }
  }

  /**
   * Destroy service and cleanup resources
   */
  destroy() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    
    this.clearCache();
    this.queues.embeddings = [];
    
    console.log('[Performance] Service destroyed');
  }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.PerformanceService = PerformanceService;
}
