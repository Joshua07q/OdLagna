// Embedding Service - Generate and manage vector embeddings for semantic search

class EmbeddingService {
  constructor() {
    this.capabilities = {
      chromeEmbeddings: false,
      geminiEmbeddings: false
    };
    this.geminiApiKey = null;
    this.fallbackApiKey = 'AIzaSyCZM5qSkZwEYPYE8pCLLFzpITUUiJPjjdQ'; // Hackathon fallback key
    this.dimensions = 768; // Standard embedding dimension
    this.cache = new Map(); // In-memory cache for embeddings
    this.db = null; // Database reference
    this.checkCapabilities();
  }

  /**
   * Check available embedding APIs
   */
  async checkCapabilities() {
    // Check for Chrome AI Embeddings API
    const globalScope = typeof window !== 'undefined' ? window : self;
    const hasAI = ('ai' in self) || (typeof globalScope !== 'undefined' && 'ai' in globalScope);
    
    console.log('[EmbeddingService] Checking for Chrome AI Embeddings...');

    if (hasAI) {
      const ai = self.ai || globalScope.ai;
      
      // Check for embeddings API (experimental)
      if ('embeddings' in ai || 'embedding' in ai) {
        try {
          const embeddingAPI = ai.embeddings || ai.embedding;
          const caps = await embeddingAPI.capabilities?.();
          this.capabilities.chromeEmbeddings = caps && caps.available !== 'no';
          console.log('[EmbeddingService] Chrome Embeddings available:', this.capabilities.chromeEmbeddings);
          this.ai = ai;
        } catch (e) {
          console.warn('[EmbeddingService] Chrome Embeddings check failed:', e);
          this.capabilities.chromeEmbeddings = false;
        }
      } else {
        console.log('[EmbeddingService] Chrome Embeddings API not found');
      }
    }

    // Check for Gemini API key
    try {
      const result = await chrome.storage.local.get(['geminiApiKey']);
      this.geminiApiKey = result.geminiApiKey || this.fallbackApiKey;
      this.capabilities.geminiEmbeddings = !!this.geminiApiKey;
      console.log('[EmbeddingService] Gemini Embeddings available:', this.capabilities.geminiEmbeddings);
    } catch (err) {
      console.warn('[EmbeddingService] Could not load Gemini API key:', err);
      this.geminiApiKey = this.fallbackApiKey;
      this.capabilities.geminiEmbeddings = true; // Use fallback key
    }

    console.log('[EmbeddingService] Final capabilities:', this.capabilities);
  }

  /**
   * Initialize database connection
   */
  async initDatabase() {
    if (!this.db) {
      this.db = window.DatabaseManager || new DatabaseManager();
      await this.db.init();
    }
    return this.db;
  }

  /**
   * Generate embedding for text
   * @param {string} text - Text to embed
   * @returns {Promise<number[]>} - 768-dimensional embedding vector
   */
  async generateEmbedding(text) {
    if (!text || text.trim().length === 0) {
      throw new Error('Text cannot be empty');
    }

    // Check cache first
    const cacheKey = this.getCacheKey(text);
    if (this.cache.has(cacheKey)) {
      console.log('[EmbeddingService] Cache hit for text');
      return this.cache.get(cacheKey);
    }

    // Try Chrome AI first
    if (this.capabilities.chromeEmbeddings) {
      try {
        const embedding = await this.generateChromeEmbedding(text);
        this.cache.set(cacheKey, embedding);
        return embedding;
      } catch (err) {
        console.warn('[EmbeddingService] Chrome embedding failed, trying Gemini:', err);
      }
    }

    // Fallback to Gemini
    if (this.capabilities.geminiEmbeddings) {
      try {
        const embedding = await this.generateGeminiEmbedding(text);
        this.cache.set(cacheKey, embedding);
        return embedding;
      } catch (err) {
        console.error('[EmbeddingService] Gemini embedding failed:', err);
        throw new Error('Failed to generate embedding: ' + err.message);
      }
    }

    throw new Error('No embedding service available. Please enable Chrome AI or add Gemini API key.');
  }

  /**
   * Generate embedding using Chrome AI
   * @param {string} text
   * @returns {Promise<number[]>}
   */
  async generateChromeEmbedding(text) {
    const ai = this.ai || self.ai || window.ai;
    if (!ai || !('embeddings' in ai || 'embedding' in ai)) {
      throw new Error('Chrome Embeddings API not available');
    }

    const embeddingAPI = ai.embeddings || ai.embedding;
    
    // Create embedder
    const embedder = await embeddingAPI.create({
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          console.log(`[EmbeddingService] Model download: ${(e.loaded * 100).toFixed(1)}%`);
        });
      }
    });

    // Generate embedding
    const result = await embedder.embed(text);
    
    // Clean up
    if (embedder.destroy) {
      embedder.destroy();
    }

    // Normalize the vector
    const normalized = this.normalizeVector(result);
    
    // Ensure correct dimensions
    if (normalized.length !== this.dimensions) {
      console.warn(`[EmbeddingService] Chrome embedding dimension mismatch: ${normalized.length} vs ${this.dimensions}`);
      // Pad or truncate to match expected dimensions
      return this.adjustDimensions(normalized, this.dimensions);
    }

    return normalized;
  }

  /**
   * Generate embedding using Gemini API
   * @param {string} text
   * @returns {Promise<number[]>}
   */
  async generateGeminiEmbedding(text) {
    if (!this.geminiApiKey) {
      throw new Error('Gemini API key not configured');
    }

    // Truncate text if too long (Gemini has token limits)
    const truncatedText = text.length > 10000 ? text.substring(0, 10000) : text;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${this.geminiApiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/text-embedding-004',
          content: {
            parts: [{ text: truncatedText }]
          }
        })
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[EmbeddingService] Gemini API error:', response.status, errorText);
      throw new Error(`Gemini API request failed: ${response.status}`);
    }

    const data = await response.json();
    const embedding = data.embedding?.values;

    if (!embedding || !Array.isArray(embedding)) {
      throw new Error('Invalid embedding response from Gemini');
    }

    // Normalize the vector
    const normalized = this.normalizeVector(embedding);

    // Ensure correct dimensions
    if (normalized.length !== this.dimensions) {
      console.warn(`[EmbeddingService] Gemini embedding dimension: ${normalized.length}, adjusting to ${this.dimensions}`);
      return this.adjustDimensions(normalized, this.dimensions);
    }

    return normalized;
  }

  /**
   * Normalize vector for cosine similarity
   * @param {number[]} vector
   * @returns {number[]}
   */
  normalizeVector(vector) {
    const magnitude = Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0));
    if (magnitude === 0) {
      return vector;
    }
    return vector.map(val => val / magnitude);
  }

  /**
   * Adjust vector dimensions by padding or truncating
   * @param {number[]} vector
   * @param {number} targetDim
   * @returns {number[]}
   */
  adjustDimensions(vector, targetDim) {
    if (vector.length === targetDim) {
      return vector;
    }
    
    if (vector.length > targetDim) {
      // Truncate
      return vector.slice(0, targetDim);
    }
    
    // Pad with zeros
    return [...vector, ...new Array(targetDim - vector.length).fill(0)];
  }

  /**
   * Generate cache key for text
   * @param {string} text
   * @returns {string}
   */
  getCacheKey(text) {
    // Simple hash function for cache key
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString();
  }

  /**
   * Clear in-memory cache
   */
  clearCache() {
    this.cache.clear();
    console.log('[EmbeddingService] Cache cleared');
  }

  /**
   * Get service capabilities
   * @returns {Object}
   */
  getCapabilities() {
    return { ...this.capabilities };
  }

  /**
   * Check if service is available
   * @returns {boolean}
   */
  isAvailable() {
    return this.capabilities.chromeEmbeddings || this.capabilities.geminiEmbeddings;
  }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.EmbeddingService = new EmbeddingService();
} else if (typeof self !== 'undefined') {
  self.EmbeddingService = new EmbeddingService();
}


/**
 * Extended EmbeddingService with storage and batch operations
 */

// Add batch generation method
EmbeddingService.prototype.batchGenerate = async function(texts) {
  if (!Array.isArray(texts) || texts.length === 0) {
    throw new Error('Texts must be a non-empty array');
  }

  console.log(`[EmbeddingService] Batch generating ${texts.length} embeddings`);
  
  const embeddings = [];
  const errors = [];

  // Process in parallel with concurrency limit
  const concurrency = 5;
  for (let i = 0; i < texts.length; i += concurrency) {
    const batch = texts.slice(i, i + concurrency);
    const promises = batch.map(async (text, idx) => {
      try {
        const embedding = await this.generateEmbedding(text);
        return { index: i + idx, embedding, error: null };
      } catch (err) {
        console.error(`[EmbeddingService] Failed to generate embedding for text ${i + idx}:`, err);
        return { index: i + idx, embedding: null, error: err.message };
      }
    });

    const results = await Promise.all(promises);
    
    for (const result of results) {
      if (result.embedding) {
        embeddings[result.index] = result.embedding;
      } else {
        errors[result.index] = result.error;
      }
    }
  }

  console.log(`[EmbeddingService] Batch complete: ${embeddings.filter(e => e).length}/${texts.length} successful`);
  
  return { embeddings, errors };
};

/**
 * Store embedding in IndexedDB
 * @param {string} seedId - Seed ID
 * @param {number[]} embedding - Embedding vector
 * @returns {Promise<void>}
 */
EmbeddingService.prototype.storeEmbedding = async function(seedId, embedding) {
  if (!seedId) {
    throw new Error('Seed ID is required');
  }
  
  if (!Array.isArray(embedding) || embedding.length === 0) {
    throw new Error('Invalid embedding vector');
  }

  await this.initDatabase();
  
  try {
    await this.db.saveEmbedding(seedId, embedding);
    console.log(`[EmbeddingService] Stored embedding for seed ${seedId}`);
  } catch (err) {
    console.error(`[EmbeddingService] Failed to store embedding for seed ${seedId}:`, err);
    throw err;
  }
};

/**
 * Retrieve embedding from IndexedDB
 * @param {string} seedId - Seed ID
 * @returns {Promise<number[]|null>}
 */
EmbeddingService.prototype.getEmbedding = async function(seedId) {
  if (!seedId) {
    throw new Error('Seed ID is required');
  }

  await this.initDatabase();
  
  try {
    const embedding = await this.db.getEmbedding(seedId);
    if (embedding) {
      console.log(`[EmbeddingService] Retrieved embedding for seed ${seedId}`);
      return embedding;
    }
    return null;
  } catch (err) {
    console.error(`[EmbeddingService] Failed to retrieve embedding for seed ${seedId}:`, err);
    return null;
  }
};

/**
 * Generate and store embedding for a seed
 * @param {string} seedId - Seed ID
 * @param {string} text - Text to embed
 * @param {boolean} useCache - Whether to check cache first (default: true)
 * @returns {Promise<number[]>}
 */
EmbeddingService.prototype.generateAndStore = async function(seedId, text, useCache = true) {
  if (!seedId || !text) {
    throw new Error('Seed ID and text are required');
  }

  // Check if embedding already exists in database
  if (useCache) {
    const existing = await this.getEmbedding(seedId);
    if (existing) {
      console.log(`[EmbeddingService] Using cached embedding for seed ${seedId}`);
      return existing;
    }
  }

  // Generate new embedding
  try {
    const embedding = await this.generateEmbedding(text);
    await this.storeEmbedding(seedId, embedding);
    return embedding;
  } catch (err) {
    console.error(`[EmbeddingService] Failed to generate and store embedding for seed ${seedId}:`, err);
    throw err;
  }
};

/**
 * Generate embeddings for a seed (title, content, and combined)
 * @param {EnhancedSeed} seed - Seed object
 * @returns {Promise<Embeddings>}
 */
EmbeddingService.prototype.generateSeedEmbeddings = async function(seed) {
  if (!seed || !seed.id) {
    throw new Error('Valid seed with ID is required');
  }

  console.log(`[EmbeddingService] Generating embeddings for seed ${seed.id}`);

  try {
    // Prepare texts
    const titleText = seed.title || '';
    const contentText = seed.content?.text || seed.content?.summary || '';
    const combinedText = `${titleText} ${contentText}`.trim();

    if (!combinedText) {
      throw new Error('No text content available for embedding');
    }

    // Generate embeddings in parallel
    const [titleEmbedding, contentEmbedding, combinedEmbedding] = await Promise.all([
      titleText ? this.generateEmbedding(titleText).catch(err => {
        console.warn('[EmbeddingService] Title embedding failed:', err);
        return null;
      }) : null,
      contentText ? this.generateEmbedding(contentText).catch(err => {
        console.warn('[EmbeddingService] Content embedding failed:', err);
        return null;
      }) : null,
      this.generateEmbedding(combinedText)
    ]);

    const embeddings = {
      title: titleEmbedding,
      content: contentEmbedding,
      combined: combinedEmbedding
    };

    // Store the combined embedding (primary for search)
    await this.storeEmbedding(seed.id.toString(), combinedEmbedding);

    console.log(`[EmbeddingService] Successfully generated embeddings for seed ${seed.id}`);
    return embeddings;
  } catch (err) {
    console.error(`[EmbeddingService] Failed to generate seed embeddings:`, err);
    throw err;
  }
};

/**
 * Batch generate and store embeddings for multiple seeds
 * @param {EnhancedSeed[]} seeds - Array of seeds
 * @returns {Promise<{success: number, failed: number, errors: Object}>}
 */
EmbeddingService.prototype.batchGenerateSeedEmbeddings = async function(seeds) {
  if (!Array.isArray(seeds) || seeds.length === 0) {
    throw new Error('Seeds must be a non-empty array');
  }

  console.log(`[EmbeddingService] Batch generating embeddings for ${seeds.length} seeds`);

  let success = 0;
  let failed = 0;
  const errors = {};

  for (const seed of seeds) {
    try {
      await this.generateSeedEmbeddings(seed);
      success++;
    } catch (err) {
      failed++;
      errors[seed.id] = err.message;
      console.error(`[EmbeddingService] Failed to generate embeddings for seed ${seed.id}:`, err);
    }
  }

  console.log(`[EmbeddingService] Batch complete: ${success} successful, ${failed} failed`);
  
  return { success, failed, errors };
};

/**
 * Delete embedding from storage
 * @param {string} seedId - Seed ID
 * @returns {Promise<void>}
 */
EmbeddingService.prototype.deleteEmbedding = async function(seedId) {
  if (!seedId) {
    throw new Error('Seed ID is required');
  }

  await this.initDatabase();
  
  try {
    const db = await this.db.init();
    const transaction = db.transaction(['embeddings'], 'readwrite');
    const store = transaction.objectStore('embeddings');
    await store.delete(seedId);
    console.log(`[EmbeddingService] Deleted embedding for seed ${seedId}`);
  } catch (err) {
    console.error(`[EmbeddingService] Failed to delete embedding for seed ${seedId}:`, err);
    throw err;
  }
};

/**
 * Get all embeddings from storage
 * @returns {Promise<Array<{seedId: string, embedding: number[]}>>}
 */
EmbeddingService.prototype.getAllEmbeddings = async function() {
  await this.initDatabase();
  
  try {
    const db = await this.db.init();
    const transaction = db.transaction(['embeddings'], 'readonly');
    const store = transaction.objectStore('embeddings');
    const request = store.getAll();
    
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error('[EmbeddingService] Failed to get all embeddings:', err);
    throw err;
  }
};

/**
 * Calculate cosine similarity between two vectors
 * @param {number[]} vec1
 * @param {number[]} vec2
 * @returns {number} Similarity score (0-1)
 */
EmbeddingService.prototype.cosineSimilarity = function(vec1, vec2) {
  if (!vec1 || !vec2 || vec1.length !== vec2.length) {
    throw new Error('Vectors must have the same length');
  }

  let dotProduct = 0;
  let mag1 = 0;
  let mag2 = 0;

  for (let i = 0; i < vec1.length; i++) {
    dotProduct += vec1[i] * vec2[i];
    mag1 += vec1[i] * vec1[i];
    mag2 += vec2[i] * vec2[i];
  }

  mag1 = Math.sqrt(mag1);
  mag2 = Math.sqrt(mag2);

  if (mag1 === 0 || mag2 === 0) {
    return 0;
  }

  return dotProduct / (mag1 * mag2);
};

/**
 * Set Gemini API key
 * @param {string} apiKey
 */
EmbeddingService.prototype.setGeminiApiKey = async function(apiKey) {
  this.geminiApiKey = apiKey;
  await chrome.storage.local.set({ geminiApiKey: apiKey });
  this.capabilities.geminiEmbeddings = !!apiKey;
  console.log('[EmbeddingService] Gemini API key updated');
};

console.log('[EmbeddingService] Service initialized');
