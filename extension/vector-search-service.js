// Vector Search Service - Semantic search using HNSW algorithm

/**
 * HNSW (Hierarchical Navigable Small World) Graph Node
 */
class HNSWNode {
  constructor(id, vector, metadata = {}) {
    this.id = id;
    this.vector = vector;
    this.metadata = metadata;
    this.connections = new Map(); // layer -> Set of neighbor IDs
  }
}

/**
 * Vector Search Service with HNSW indexing
 */
class VectorSearchService {
  constructor() {
    this.nodes = new Map(); // seedId -> HNSWNode
    this.layers = []; // Array of layers, each containing node IDs
    this.entryPoint = null; // Entry point for search
    this.M = 16; // Max connections per layer
    this.efConstruction = 200; // Size of dynamic candidate list during construction
    this.efSearch = 50; // Size of dynamic candidate list during search
    this.mL = 1.0 / Math.log(2.0); // Level generation multiplier
    this.db = null;
    this.isIndexBuilt = false;
    this.indexBuildPromise = null;
    this.dimensions = 768; // Default embedding dimensions
    
    console.log('[VectorSearch] Service initialized');
    
    // Build index on initialization (async, non-blocking)
    this.buildIndex().catch(err => {
      console.error('[VectorSearch] Failed to build index on initialization:', err);
    });
  }

  /**
   * Initialize database connection
   */
  async initDatabase() {
    if (!this.db) {
      const globalScope = typeof window !== 'undefined' ? window : self;
      this.db = globalScope.DatabaseManager || new DatabaseManager();
      await this.db.init();
    }
    return this.db;
  }

  /**
   * Build index from stored embeddings on startup
   * @returns {Promise<void>}
   */
  async buildIndex() {
    // Prevent multiple simultaneous builds
    if (this.indexBuildPromise) {
      return this.indexBuildPromise;
    }

    this.indexBuildPromise = this._buildIndexInternal();
    return this.indexBuildPromise;
  }

  async _buildIndexInternal() {
    if (this.isIndexBuilt) {
      console.log('[VectorSearch] Index already built');
      return;
    }

    console.log('[VectorSearch] Building index from stored embeddings...');
    const startTime = Date.now();

    try {
      await this.initDatabase();
      
      // Load all vector index entries from database
      const indexEntries = await this.db.getAllVectorIndex();
      
      if (!indexEntries || indexEntries.length === 0) {
        console.log('[VectorSearch] No embeddings found, index is empty');
        this.isIndexBuilt = true;
        this.logIndexStats();
        return;
      }

      console.log(`[VectorSearch] Loading ${indexEntries.length} vectors into index`);

      // Clear existing index
      this.nodes.clear();
      this.layers = [];
      this.entryPoint = null;

      // Add each vector to the index with progress logging
      let processed = 0;
      const logInterval = Math.max(1, Math.floor(indexEntries.length / 10)); // Log every 10%
      
      for (const entry of indexEntries) {
        if (entry.embedding && Array.isArray(entry.embedding)) {
          await this.addVector(entry.seedId, entry.embedding, entry.metadata);
          processed++;
          
          if (processed % logInterval === 0) {
            const progress = Math.round((processed / indexEntries.length) * 100);
            console.log(`[VectorSearch] Index build progress: ${progress}% (${processed}/${indexEntries.length})`);
          }
        }
      }

      this.isIndexBuilt = true;
      const duration = Date.now() - startTime;
      console.log(`[VectorSearch] Index built successfully with ${this.nodes.size} nodes in ${duration}ms`);
      this.logIndexStats();
    } catch (err) {
      console.error('[VectorSearch] Failed to build index:', err);
      this.isIndexBuilt = false;
      throw err;
    } finally {
      this.indexBuildPromise = null;
    }
  }

  /**
   * Log index statistics
   */
  logIndexStats() {
    const stats = this.getStats();
    console.log('[VectorSearch] Index Statistics:', {
      nodeCount: stats.nodeCount,
      layerCount: stats.layerCount,
      isBuilt: stats.isBuilt,
      entryPoint: stats.entryPoint,
      avgConnectionsPerNode: this.getAvgConnectionsPerNode()
    });
  }

  /**
   * Get average connections per node
   * @returns {number}
   */
  getAvgConnectionsPerNode() {
    if (this.nodes.size === 0) return 0;
    
    let totalConnections = 0;
    for (const node of this.nodes.values()) {
      for (const connections of node.connections.values()) {
        totalConnections += connections.size;
      }
    }
    
    return totalConnections / this.nodes.size;
  }

  /**
   * Add vector to index (incremental update)
   * @param {string} seedId
   * @param {number[]} vector
   * @param {Object} metadata
   * @returns {Promise<void>}
   */
  async addVector(seedId, vector, metadata = {}) {
    if (!seedId || !vector || !Array.isArray(vector)) {
      throw new Error('Invalid vector data');
    }

    // Normalize vector
    const normalized = this.normalizeVector(vector);

    // Determine layer for this node
    const level = this.getRandomLevel();

    // Create node
    const node = new HNSWNode(seedId, normalized, metadata);
    
    // Initialize connections for each layer
    for (let l = 0; l <= level; l++) {
      node.connections.set(l, new Set());
    }

    // Add to nodes map
    this.nodes.set(seedId, node);

    // If this is the first node, make it the entry point
    if (this.entryPoint === null) {
      this.entryPoint = seedId;
      this.layers = Array(level + 1).fill(null).map(() => new Set());
      for (let l = 0; l <= level; l++) {
        this.layers[l].add(seedId);
      }
      return;
    }

    // Ensure we have enough layers
    while (this.layers.length <= level) {
      this.layers.push(new Set());
    }

    // Add to layers
    for (let l = 0; l <= level; l++) {
      this.layers[l].add(seedId);
    }

    // Insert into graph
    let currentNode = this.entryPoint;
    
    // Search for nearest neighbors from top to target layer
    for (let lc = this.layers.length - 1; lc > level; lc--) {
      const nearest = this.searchLayer(vector, currentNode, 1, lc);
      if (nearest.length > 0) {
        currentNode = nearest[0].id;
      }
    }

    // Insert at layers from level down to 0
    for (let lc = level; lc >= 0; lc--) {
      const candidates = this.searchLayer(vector, currentNode, this.efConstruction, lc);
      
      // Select M nearest neighbors
      const M = lc === 0 ? this.M * 2 : this.M;
      const neighbors = this.selectNeighbors(candidates, M);

      // Add bidirectional links
      for (const neighbor of neighbors) {
        node.connections.get(lc).add(neighbor.id);
        
        const neighborNode = this.nodes.get(neighbor.id);
        if (neighborNode) {
          neighborNode.connections.get(lc).add(seedId);
          
          // Prune neighbors if needed
          if (neighborNode.connections.get(lc).size > M) {
            this.pruneConnections(neighborNode, lc, M);
          }
        }
      }

      if (neighbors.length > 0) {
        currentNode = neighbors[0].id;
      }
    }

    // Update entry point if this node is at a higher layer
    if (level > this.layers.length - 1 || 
        (this.entryPoint && level > this.getNodeLevel(this.entryPoint))) {
      this.entryPoint = seedId;
    }

    // Persist to database
    await this.persistVectorIndex(seedId, normalized, metadata);
  }

  /**
   * Search layer for nearest neighbors
   * @param {number[]} query
   * @param {string} entryPointId
   * @param {number} ef
   * @param {number} layer
   * @returns {Array<{id: string, distance: number}>}
   */
  searchLayer(query, entryPointId, ef, layer) {
    const visited = new Set();
    const candidates = new MinHeap(); // Min heap by distance
    const results = new MaxHeap(); // Max heap by distance

    const entryNode = this.nodes.get(entryPointId);
    if (!entryNode) {
      return [];
    }

    const entryDist = this.distance(query, entryNode.vector);
    candidates.push({ id: entryPointId, distance: entryDist });
    results.push({ id: entryPointId, distance: entryDist });
    visited.add(entryPointId);

    while (candidates.size() > 0) {
      const current = candidates.pop();
      
      if (current.distance > results.peek().distance) {
        break;
      }

      const currentNode = this.nodes.get(current.id);
      if (!currentNode || !currentNode.connections.has(layer)) {
        continue;
      }

      // Check all neighbors at this layer
      for (const neighborId of currentNode.connections.get(layer)) {
        if (visited.has(neighborId)) {
          continue;
        }
        visited.add(neighborId);

        const neighborNode = this.nodes.get(neighborId);
        if (!neighborNode) {
          continue;
        }

        const dist = this.distance(query, neighborNode.vector);

        if (dist < results.peek().distance || results.size() < ef) {
          candidates.push({ id: neighborId, distance: dist });
          results.push({ id: neighborId, distance: dist });

          if (results.size() > ef) {
            results.pop();
          }
        }
      }
    }

    return results.toArray().sort((a, b) => a.distance - b.distance);
  }

  /**
   * Select best neighbors using heuristic
   * @param {Array} candidates
   * @param {number} M
   * @returns {Array}
   */
  selectNeighbors(candidates, M) {
    if (candidates.length <= M) {
      return candidates;
    }

    // Simple heuristic: select M nearest
    return candidates.slice(0, M);
  }

  /**
   * Prune connections to maintain M limit
   * @param {HNSWNode} node
   * @param {number} layer
   * @param {number} M
   */
  pruneConnections(node, layer, M) {
    const connections = node.connections.get(layer);
    if (connections.size <= M) {
      return;
    }

    // Calculate distances to all neighbors
    const neighbors = Array.from(connections).map(neighborId => {
      const neighborNode = this.nodes.get(neighborId);
      const dist = neighborNode ? this.distance(node.vector, neighborNode.vector) : Infinity;
      return { id: neighborId, distance: dist };
    });

    // Sort by distance and keep M nearest
    neighbors.sort((a, b) => a.distance - b.distance);
    const toKeep = new Set(neighbors.slice(0, M).map(n => n.id));

    // Update connections
    node.connections.set(layer, toKeep);
  }

  /**
   * Get random level for new node
   * @returns {number}
   */
  getRandomLevel() {
    let level = 0;
    while (Math.random() < 0.5 && level < 16) {
      level++;
    }
    return level;
  }

  /**
   * Get level of a node
   * @param {string} nodeId
   * @returns {number}
   */
  getNodeLevel(nodeId) {
    const node = this.nodes.get(nodeId);
    if (!node) {
      return -1;
    }
    return Math.max(...Array.from(node.connections.keys()));
  }

  /**
   * Calculate distance between vectors (1 - cosine similarity)
   * @param {number[]} vec1
   * @param {number[]} vec2
   * @returns {number}
   */
  distance(vec1, vec2) {
    return 1 - this.cosineSimilarity(vec1, vec2);
  }

  /**
   * Calculate cosine similarity
   * @param {number[]} vec1
   * @param {number[]} vec2
   * @returns {number}
   */
  cosineSimilarity(vec1, vec2) {
    if (vec1.length !== vec2.length) {
      throw new Error('Vectors must have same length');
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
  }

  /**
   * Normalize vector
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
   * Persist vector index to database
   * @param {string} seedId
   * @param {number[]} embedding
   * @param {Object} metadata
   * @returns {Promise<void>}
   */
  async persistVectorIndex(seedId, embedding, metadata) {
    try {
      await this.initDatabase();
      await this.db.saveVectorIndex({
        seedId,
        embedding,
        metadata: {
          timestamp: metadata.timestamp || Date.now(),
          contentType: metadata.contentType || 'other',
          domain: metadata.domain || ''
        }
      });
    } catch (err) {
      console.error('[VectorSearch] Failed to persist vector index:', err);
    }
  }

  /**
   * Delete vector from index
   * @param {string} seedId
   * @returns {Promise<void>}
   */
  async deleteVector(seedId) {
    const node = this.nodes.get(seedId);
    if (!node) {
      return;
    }

    // Remove connections from neighbors
    for (const [layer, connections] of node.connections) {
      for (const neighborId of connections) {
        const neighbor = this.nodes.get(neighborId);
        if (neighbor && neighbor.connections.has(layer)) {
          neighbor.connections.get(layer).delete(seedId);
        }
      }
    }

    // Remove from layers
    for (let l = 0; l < this.layers.length; l++) {
      this.layers[l].delete(seedId);
    }

    // Remove node
    this.nodes.delete(seedId);

    // Update entry point if needed
    if (this.entryPoint === seedId) {
      this.entryPoint = this.nodes.size > 0 ? this.nodes.keys().next().value : null;
    }

    // Delete from database
    try {
      await this.initDatabase();
      const db = await this.db.init();
      const transaction = db.transaction(['vectorIndex'], 'readwrite');
      const store = transaction.objectStore('vectorIndex');
      await store.delete(seedId);
    } catch (err) {
      console.error('[VectorSearch] Failed to delete from database:', err);
    }
  }

  /**
   * Get index statistics
   * @returns {Object}
   */
  getStats() {
    return {
      nodeCount: this.nodes.size,
      layerCount: this.layers.length,
      isBuilt: this.isIndexBuilt,
      entryPoint: this.entryPoint,
      isReady: this.isReady()
    };
  }

  /**
   * Check if service is ready for search
   * @returns {boolean}
   */
  isReady() {
    return this.isIndexBuilt && this.nodes.size > 0;
  }

  /**
   * Wait for index to be built
   * @param {number} timeout - Timeout in milliseconds (default: 30000)
   * @returns {Promise<boolean>}
   */
  async waitForIndex(timeout = 30000) {
    const startTime = Date.now();
    
    while (!this.isIndexBuilt) {
      if (Date.now() - startTime > timeout) {
        console.warn('[VectorSearch] Timeout waiting for index to build');
        return false;
      }
      
      // Wait 100ms before checking again
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    return true;
  }
}

/**
 * Min Heap for candidate management
 */
class MinHeap {
  constructor() {
    this.heap = [];
  }

  push(item) {
    this.heap.push(item);
    this.bubbleUp(this.heap.length - 1);
  }

  pop() {
    if (this.heap.length === 0) return null;
    if (this.heap.length === 1) return this.heap.pop();

    const min = this.heap[0];
    this.heap[0] = this.heap.pop();
    this.bubbleDown(0);
    return min;
  }

  peek() {
    return this.heap[0];
  }

  size() {
    return this.heap.length;
  }

  bubbleUp(index) {
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);
      if (this.heap[index].distance >= this.heap[parentIndex].distance) break;
      [this.heap[index], this.heap[parentIndex]] = [this.heap[parentIndex], this.heap[index]];
      index = parentIndex;
    }
  }

  bubbleDown(index) {
    while (true) {
      let minIndex = index;
      const leftChild = 2 * index + 1;
      const rightChild = 2 * index + 2;

      if (leftChild < this.heap.length && 
          this.heap[leftChild].distance < this.heap[minIndex].distance) {
        minIndex = leftChild;
      }

      if (rightChild < this.heap.length && 
          this.heap[rightChild].distance < this.heap[minIndex].distance) {
        minIndex = rightChild;
      }

      if (minIndex === index) break;

      [this.heap[index], this.heap[minIndex]] = [this.heap[minIndex], this.heap[index]];
      index = minIndex;
    }
  }
}

/**
 * Max Heap for result management
 */
class MaxHeap {
  constructor() {
    this.heap = [];
  }

  push(item) {
    this.heap.push(item);
    this.bubbleUp(this.heap.length - 1);
  }

  pop() {
    if (this.heap.length === 0) return null;
    if (this.heap.length === 1) return this.heap.pop();

    const max = this.heap[0];
    this.heap[0] = this.heap.pop();
    this.bubbleDown(0);
    return max;
  }

  peek() {
    return this.heap[0];
  }

  size() {
    return this.heap.length;
  }

  toArray() {
    return [...this.heap];
  }

  bubbleUp(index) {
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);
      if (this.heap[index].distance <= this.heap[parentIndex].distance) break;
      [this.heap[index], this.heap[parentIndex]] = [this.heap[parentIndex], this.heap[index]];
      index = parentIndex;
    }
  }

  bubbleDown(index) {
    while (true) {
      let maxIndex = index;
      const leftChild = 2 * index + 1;
      const rightChild = 2 * index + 2;

      if (leftChild < this.heap.length && 
          this.heap[leftChild].distance > this.heap[maxIndex].distance) {
        maxIndex = leftChild;
      }

      if (rightChild < this.heap.length && 
          this.heap[rightChild].distance > this.heap[maxIndex].distance) {
        maxIndex = rightChild;
      }

      if (maxIndex === index) break;

      [this.heap[index], this.heap[maxIndex]] = [this.heap[maxIndex], this.heap[index]];
      index = maxIndex;
    }
  }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.VectorSearchService = new VectorSearchService();
} else if (typeof self !== 'undefined') {
  self.VectorSearchService = new VectorSearchService();
}

console.log('[VectorSearch] Module loaded');

/**
 * Extended VectorSearchService with semantic and hybrid search
 */

/**
 * Perform semantic search
 * @param {string} query - Search query text
 * @param {SearchOptions} options - Search options
 * @returns {Promise<SearchResult[]>}
 */
VectorSearchService.prototype.search = async function(query, options = {}) {
  const startTime = Date.now();
  const globalScope = typeof window !== 'undefined' ? window : self;
  
  // Check performance service cache first
  if (globalScope.PerformanceService) {
    const cached = globalScope.PerformanceService.getCachedSearchResults(query);
    if (cached) {
      console.log('[VectorSearch] Using cached results');
      return cached;
    }
  }
  
  // Ensure index is built
  if (!this.isIndexBuilt) {
    await this.buildIndex();
  }

  if (this.nodes.size === 0) {
    console.log('[VectorSearch] Index is empty, no results');
    return [];
  }

  // Default options
  const {
    limit = 10,
    threshold = 0.7,
    timeRange = null,
    contentTypes = null,
    domains = null
  } = options;

  try {
    // Generate embedding for query
    const embeddingService = globalScope.EmbeddingService;
    if (!embeddingService) {
      throw new Error('EmbeddingService not available');
    }

    console.log('[VectorSearch] Generating query embedding...');
    const queryEmbedding = await embeddingService.generateEmbedding(query);
    const normalizedQuery = this.normalizeVector(queryEmbedding);

    // Perform vector search
    console.log('[VectorSearch] Searching index...');
    const candidates = this.knnSearch(normalizedQuery, limit * 3); // Get more candidates for filtering

    // Load seed data and apply filters
    await this.initDatabase();
    const results = [];

    for (const candidate of candidates) {
      // Convert distance to similarity score
      const similarity = 1 - candidate.distance;
      
      // Apply similarity threshold
      if (similarity < threshold) {
        continue;
      }

      // Load seed data
      const seed = await this.db.getSeed(candidate.id);
      if (!seed) {
        continue;
      }

      // Apply filters
      if (timeRange && (seed.timestamp < timeRange.start || seed.timestamp > timeRange.end)) {
        continue;
      }

      if (contentTypes && contentTypes.length > 0) {
        if (!seed.content?.contentType || !contentTypes.includes(seed.content.contentType)) {
          continue;
        }
      }

      if (domains && domains.length > 0) {
        if (!seed.metadata?.domain || !domains.includes(seed.metadata.domain)) {
          continue;
        }
      }

      results.push({
        seed,
        score: similarity,
        matchedFields: ['content', 'title']
      });

      if (results.length >= limit) {
        break;
      }
    }

    const duration = Date.now() - startTime;
    console.log(`[VectorSearch] Search completed in ${duration}ms, found ${results.length} results`);

    // Cache results in performance service
    if (globalScope.PerformanceService) {
      globalScope.PerformanceService.cacheSearchResults(query, results);
    }

    return results;
  } catch (err) {
    console.error('[VectorSearch] Search failed:', err);
    throw err;
  }
};

/**
 * K-nearest neighbors search
 * @param {number[]} query
 * @param {number} k
 * @returns {Array<{id: string, distance: number}>}
 */
VectorSearchService.prototype.knnSearch = function(query, k) {
  // Defensive check for empty index
  if (!this.entryPoint || this.nodes.size === 0) {
    console.log('[VectorSearch] Index is empty, cannot perform kNN search');
    return [];
  }

  // Defensive check for valid query
  if (!query || !Array.isArray(query) || query.length === 0) {
    console.warn('[VectorSearch] Invalid query vector for kNN search');
    return [];
  }

  let currentNode = this.entryPoint;
  const entryPointNode = this.nodes.get(currentNode);
  if (!entryPointNode) {
    console.error('[VectorSearch] Entry point node not found');
    return [];
  }
  
  let currentDist = this.distance(query, entryPointNode.vector);

  // Search from top layer to layer 1
  for (let lc = this.layers.length - 1; lc > 0; lc--) {
    let changed = true;
    while (changed) {
      changed = false;
      const node = this.nodes.get(currentNode);
      if (!node || !node.connections.has(lc)) {
        break;
      }

      for (const neighborId of node.connections.get(lc)) {
        const neighborNode = this.nodes.get(neighborId);
        if (!neighborNode) continue;

        const dist = this.distance(query, neighborNode.vector);
        if (dist < currentDist) {
          currentNode = neighborId;
          currentDist = dist;
          changed = true;
        }
      }
    }
  }

  // Search at layer 0 with ef
  const results = this.searchLayer(query, currentNode, Math.max(this.efSearch, k), 0);
  
  return results.slice(0, k);
};

/**
 * Find similar seeds to a given seed
 * @param {string} seedId
 * @param {number} limit
 * @returns {Promise<SearchResult[]>}
 */
VectorSearchService.prototype.findSimilar = async function(seedId, limit = 5) {
  // Ensure index is built
  if (!this.isIndexBuilt) {
    console.log('[VectorSearch] Index not built, building now...');
    await this.buildIndex();
  }

  // Check if index is empty
  if (this.nodes.size === 0) {
    console.log('[VectorSearch] Index is empty, no similar seeds available');
    return [];
  }

  const node = this.nodes.get(seedId);
  if (!node) {
    console.warn('[VectorSearch] Seed not found in index:', seedId);
    return [];
  }

  // Use the seed's vector as query
  const candidates = this.knnSearch(node.vector, limit + 1); // +1 to exclude self

  await this.initDatabase();
  const results = [];

  for (const candidate of candidates) {
    // Skip the seed itself
    if (candidate.id === seedId) {
      continue;
    }

    const seed = await this.db.getSeed(candidate.id);
    if (!seed) {
      continue;
    }

    results.push({
      seed,
      score: 1 - candidate.distance,
      matchedFields: ['content']
    });

    if (results.length >= limit) {
      break;
    }
  }

  return results;
};

/**
 * Hybrid search combining vector search with keyword matching
 * @param {string} query
 * @param {SearchOptions} options
 * @returns {Promise<SearchResult[]>}
 */
VectorSearchService.prototype.hybridSearch = async function(query, options = {}) {
  const startTime = Date.now();
  
  const {
    limit = 10,
    threshold = 0.7,
    timeRange = null,
    contentTypes = null,
    domains = null,
    keywordWeight = 0.3, // Weight for keyword matching (0-1)
    vectorWeight = 0.7   // Weight for vector similarity (0-1)
  } = options;

  try {
    // Perform vector search
    const vectorResults = await this.search(query, {
      limit: limit * 2,
      threshold: threshold * 0.8, // Lower threshold for hybrid
      timeRange,
      contentTypes,
      domains
    });

    // Perform keyword search
    const keywords = this.extractKeywords(query);
    const keywordResults = await this.keywordSearch(keywords, {
      limit: limit * 2,
      timeRange,
      contentTypes,
      domains
    });

    // Combine results with weighted scoring
    const combinedScores = new Map();

    // Add vector search scores
    for (const result of vectorResults) {
      const seedId = result.seed.id;
      combinedScores.set(seedId, {
        seed: result.seed,
        vectorScore: result.score,
        keywordScore: 0,
        matchedFields: new Set(result.matchedFields)
      });
    }

    // Add keyword search scores
    for (const result of keywordResults) {
      const seedId = result.seed.id;
      if (combinedScores.has(seedId)) {
        const existing = combinedScores.get(seedId);
        existing.keywordScore = result.score;
        result.matchedFields.forEach(f => existing.matchedFields.add(f));
      } else {
        combinedScores.set(seedId, {
          seed: result.seed,
          vectorScore: 0,
          keywordScore: result.score,
          matchedFields: new Set(result.matchedFields)
        });
      }
    }

    // Calculate combined scores and apply time decay
    const results = [];
    const now = Date.now();
    const oneDay = 24 * 60 * 60 * 1000;

    for (const [seedId, data] of combinedScores) {
      // Weighted combination
      let combinedScore = (data.vectorScore * vectorWeight) + (data.keywordScore * keywordWeight);

      // Apply time decay (more recent = higher score)
      const ageInDays = (now - data.seed.timestamp) / oneDay;
      const timeDecay = Math.exp(-ageInDays / 30); // Decay over 30 days
      combinedScore *= (0.7 + 0.3 * timeDecay); // 70% base + 30% recency bonus

      results.push({
        seed: data.seed,
        score: combinedScore,
        matchedFields: Array.from(data.matchedFields),
        vectorScore: data.vectorScore,
        keywordScore: data.keywordScore
      });
    }

    // Sort by combined score and limit
    results.sort((a, b) => b.score - a.score);
    const finalResults = results.slice(0, limit);

    const duration = Date.now() - startTime;
    console.log(`[VectorSearch] Hybrid search completed in ${duration}ms, found ${finalResults.length} results`);

    return finalResults;
  } catch (err) {
    console.error('[VectorSearch] Hybrid search failed:', err);
    throw err;
  }
};

/**
 * Extract keywords from query
 * @param {string} query
 * @returns {string[]}
 */
VectorSearchService.prototype.extractKeywords = function(query) {
  // Remove common stop words
  const stopWords = new Set([
    'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from',
    'has', 'he', 'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the',
    'to', 'was', 'will', 'with', 'show', 'me', 'find', 'get', 'what',
    'where', 'when', 'how', 'i', 'my', 'about'
  ]);

  const words = query.toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 2 && !stopWords.has(word));

  return [...new Set(words)]; // Remove duplicates
};

/**
 * Keyword-based search
 * @param {string[]} keywords
 * @param {Object} options
 * @returns {Promise<SearchResult[]>}
 */
VectorSearchService.prototype.keywordSearch = async function(keywords, options = {}) {
  const {
    limit = 10,
    timeRange = null,
    contentTypes = null,
    domains = null
  } = options;

  await this.initDatabase();
  
  // Get all seeds
  const allSeeds = await this.db.getAllSeeds();
  
  const results = [];

  for (const seed of allSeeds) {
    // Apply filters
    if (timeRange && (seed.timestamp < timeRange.start || seed.timestamp > timeRange.end)) {
      continue;
    }

    if (contentTypes && contentTypes.length > 0) {
      if (!seed.content?.contentType || !contentTypes.includes(seed.content.contentType)) {
        continue;
      }
    }

    if (domains && domains.length > 0) {
      if (!seed.metadata?.domain || !domains.includes(seed.metadata.domain)) {
        continue;
      }
    }

    // Calculate keyword match score
    const searchText = `${seed.title} ${seed.content?.text || ''} ${seed.content?.summary || ''}`.toLowerCase();
    const matchedFields = [];
    let matchCount = 0;

    for (const keyword of keywords) {
      const regex = new RegExp(`\\b${keyword}\\b`, 'gi');
      const matches = searchText.match(regex);
      if (matches) {
        matchCount += matches.length;
        
        // Track which fields matched
        if (seed.title.toLowerCase().includes(keyword)) {
          matchedFields.push('title');
        }
        if (seed.content?.text?.toLowerCase().includes(keyword)) {
          matchedFields.push('content');
        }
        if (seed.content?.summary?.toLowerCase().includes(keyword)) {
          matchedFields.push('summary');
        }
      }
    }

    if (matchCount > 0) {
      // Score based on match count and keyword coverage
      const coverage = matchCount / keywords.length;
      const score = Math.min(coverage, 1.0);

      results.push({
        seed,
        score,
        matchedFields: [...new Set(matchedFields)]
      });
    }
  }

  // Sort by score and limit
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
};

/**
 * Parse natural language time queries
 * @param {string} query
 * @returns {TimeRange|null}
 */
VectorSearchService.prototype.parseTimeQuery = function(query) {
  const now = Date.now();
  const oneHour = 60 * 60 * 1000;
  const oneDay = 24 * oneHour;
  const oneWeek = 7 * oneDay;
  const oneMonth = 30 * oneDay;

  const lowerQuery = query.toLowerCase();

  // Today
  if (lowerQuery.includes('today')) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    return { start: startOfDay.getTime(), end: now };
  }

  // Yesterday
  if (lowerQuery.includes('yesterday')) {
    const startOfYesterday = new Date();
    startOfYesterday.setDate(startOfYesterday.getDate() - 1);
    startOfYesterday.setHours(0, 0, 0, 0);
    const endOfYesterday = new Date(startOfYesterday);
    endOfYesterday.setHours(23, 59, 59, 999);
    return { start: startOfYesterday.getTime(), end: endOfYesterday.getTime() };
  }

  // This morning
  if (lowerQuery.includes('this morning') || lowerQuery.includes('morning')) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const noon = new Date();
    noon.setHours(12, 0, 0, 0);
    return { start: startOfDay.getTime(), end: noon.getTime() };
  }

  // Last hour
  if (lowerQuery.includes('last hour') || lowerQuery.includes('past hour')) {
    return { start: now - oneHour, end: now };
  }

  // Last N hours
  const hoursMatch = lowerQuery.match(/last (\d+) hours?/);
  if (hoursMatch) {
    const hours = parseInt(hoursMatch[1]);
    return { start: now - (hours * oneHour), end: now };
  }

  // Last N days
  const daysMatch = lowerQuery.match(/last (\d+) days?/);
  if (daysMatch) {
    const days = parseInt(daysMatch[1]);
    return { start: now - (days * oneDay), end: now };
  }

  // Last week
  if (lowerQuery.includes('last week') || lowerQuery.includes('past week')) {
    return { start: now - oneWeek, end: now };
  }

  // Last month
  if (lowerQuery.includes('last month') || lowerQuery.includes('past month')) {
    return { start: now - oneMonth, end: now };
  }

  // This week
  if (lowerQuery.includes('this week')) {
    const startOfWeek = new Date();
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    return { start: startOfWeek.getTime(), end: now };
  }

  return null;
};

/**
 * Index a seed (convenience method)
 * @param {EnhancedSeed} seed
 * @returns {Promise<void>}
 */
VectorSearchService.prototype.indexSeed = async function(seed) {
  if (!seed || !seed.id) {
    throw new Error('Invalid seed');
  }

  // Get or generate embedding
  const globalScope = typeof window !== 'undefined' ? window : self;
  const embeddingService = globalScope.EmbeddingService;
  if (!embeddingService) {
    throw new Error('EmbeddingService not available');
  }

  let embedding = await embeddingService.getEmbedding(seed.id.toString());
  
  if (!embedding) {
    // Generate new embedding
    const text = `${seed.title} ${seed.content?.summary || seed.content?.text || ''}`.trim();
    if (!text) {
      throw new Error('No text content for embedding');
    }
    
    embedding = await embeddingService.generateEmbedding(text);
    await embeddingService.storeEmbedding(seed.id.toString(), embedding);
  }

  // Add to vector index
  await this.addVector(seed.id.toString(), embedding, {
    timestamp: seed.timestamp,
    contentType: seed.content?.contentType || 'other',
    domain: seed.metadata?.domain || ''
  });

  console.log(`[VectorSearch] Indexed seed ${seed.id}`);
};

/**
 * Rebuild index from scratch
 * @returns {Promise<void>}
 */
VectorSearchService.prototype.rebuildIndex = async function() {
  console.log('[VectorSearch] Rebuilding index from scratch...');
  
  // Clear existing index
  this.nodes.clear();
  this.layers = [];
  this.entryPoint = null;
  this.isIndexBuilt = false;

  // Rebuild
  await this.buildIndex();
};

/**
 * Generate embedding for screenshot using visual features
 * @param {Blob|string} screenshot - Screenshot blob or data URL
 * @returns {Promise<number[]>}
 */
VectorSearchService.prototype.generateScreenshotEmbedding = async function(screenshot) {
  try {
    // Convert to data URL if blob
    let dataUrl = screenshot;
    if (screenshot instanceof Blob) {
      dataUrl = await this.blobToDataUrl(screenshot);
    }

    // Create image element
    const img = await this.loadImage(dataUrl);
    
    // Extract visual features
    const features = await this.extractVisualFeatures(img);
    
    // Normalize to embedding vector
    const embedding = this.normalizeVector(features);
    
    return embedding;
  } catch (err) {
    console.error('[VectorSearch] Failed to generate screenshot embedding:', err);
    throw err;
  }
};

/**
 * Load image from data URL
 * @param {string} dataUrl
 * @returns {Promise<HTMLImageElement>}
 */
VectorSearchService.prototype.loadImage = function(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = dataUrl;
  });
};

/**
 * Extract visual features from image
 * Uses color histogram and edge detection for feature extraction
 * @param {HTMLImageElement} img
 * @returns {Promise<number[]>}
 */
VectorSearchService.prototype.extractVisualFeatures = async function(img) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  
  // Resize to standard size for consistent features
  const targetWidth = 224;
  const targetHeight = 224;
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  
  // Draw image
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  
  // Get image data
  const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
  const data = imageData.data;
  
  // Extract features
  const features = [];
  
  // 1. Color histogram (RGB channels, 8 bins each = 24 features)
  const colorHistogram = this.computeColorHistogram(data, 8);
  features.push(...colorHistogram);
  
  // 2. Grayscale histogram (16 bins = 16 features)
  const grayHistogram = this.computeGrayscaleHistogram(data, 16);
  features.push(...grayHistogram);
  
  // 3. Edge features (4 directional edge strengths = 4 features)
  const edgeFeatures = this.computeEdgeFeatures(imageData);
  features.push(...edgeFeatures);
  
  // 4. Spatial color distribution (divide into 4x4 grid, average color per cell = 48 features)
  const spatialFeatures = this.computeSpatialColorFeatures(data, targetWidth, targetHeight, 4);
  features.push(...spatialFeatures);
  
  // 5. Texture features (variance and entropy = 2 features)
  const textureFeatures = this.computeTextureFeatures(data);
  features.push(...textureFeatures);
  
  // Pad or truncate to match embedding dimensions (768)
  while (features.length < this.dimensions) {
    features.push(0);
  }
  
  return features.slice(0, this.dimensions);
};

/**
 * Compute color histogram
 * @param {Uint8ClampedArray} data - Image pixel data
 * @param {number} bins - Number of bins per channel
 * @returns {number[]}
 */
VectorSearchService.prototype.computeColorHistogram = function(data, bins) {
  const histogram = {
    r: new Array(bins).fill(0),
    g: new Array(bins).fill(0),
    b: new Array(bins).fill(0)
  };
  
  const binSize = 256 / bins;
  
  for (let i = 0; i < data.length; i += 4) {
    const r = Math.floor(data[i] / binSize);
    const g = Math.floor(data[i + 1] / binSize);
    const b = Math.floor(data[i + 2] / binSize);
    
    histogram.r[Math.min(r, bins - 1)]++;
    histogram.g[Math.min(g, bins - 1)]++;
    histogram.b[Math.min(b, bins - 1)]++;
  }
  
  // Normalize
  const totalPixels = data.length / 4;
  const normalized = [
    ...histogram.r.map(v => v / totalPixels),
    ...histogram.g.map(v => v / totalPixels),
    ...histogram.b.map(v => v / totalPixels)
  ];
  
  return normalized;
};

/**
 * Compute grayscale histogram
 * @param {Uint8ClampedArray} data - Image pixel data
 * @param {number} bins - Number of bins
 * @returns {number[]}
 */
VectorSearchService.prototype.computeGrayscaleHistogram = function(data, bins) {
  const histogram = new Array(bins).fill(0);
  const binSize = 256 / bins;
  
  for (let i = 0; i < data.length; i += 4) {
    const gray = Math.floor((data[i] + data[i + 1] + data[i + 2]) / 3);
    const bin = Math.floor(gray / binSize);
    histogram[Math.min(bin, bins - 1)]++;
  }
  
  // Normalize
  const totalPixels = data.length / 4;
  return histogram.map(v => v / totalPixels);
};

/**
 * Compute edge features using Sobel operator
 * @param {ImageData} imageData
 * @returns {number[]}
 */
VectorSearchService.prototype.computeEdgeFeatures = function(imageData) {
  const width = imageData.width;
  const height = imageData.height;
  const data = imageData.data;
  
  // Convert to grayscale
  const gray = new Array(width * height);
  for (let i = 0; i < data.length; i += 4) {
    gray[i / 4] = (data[i] + data[i + 1] + data[i + 2]) / 3;
  }
  
  // Sobel kernels
  const sobelX = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
  const sobelY = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
  
  let edgeStrength = 0;
  let horizontalEdges = 0;
  let verticalEdges = 0;
  let diagonalEdges = 0;
  
  // Apply Sobel operator
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let gx = 0;
      let gy = 0;
      
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const idx = (y + ky) * width + (x + kx);
          const kernelIdx = (ky + 1) * 3 + (kx + 1);
          gx += gray[idx] * sobelX[kernelIdx];
          gy += gray[idx] * sobelY[kernelIdx];
        }
      }
      
      const magnitude = Math.sqrt(gx * gx + gy * gy);
      edgeStrength += magnitude;
      
      // Classify edge direction
      if (Math.abs(gx) > Math.abs(gy)) {
        verticalEdges += magnitude;
      } else {
        horizontalEdges += magnitude;
      }
      
      if (Math.abs(gx) > 0 && Math.abs(gy) > 0) {
        diagonalEdges += magnitude;
      }
    }
  }
  
  // Normalize
  const totalPixels = (width - 2) * (height - 2);
  return [
    edgeStrength / totalPixels / 255,
    horizontalEdges / totalPixels / 255,
    verticalEdges / totalPixels / 255,
    diagonalEdges / totalPixels / 255
  ];
};

/**
 * Compute spatial color features (grid-based average colors)
 * @param {Uint8ClampedArray} data - Image pixel data
 * @param {number} width - Image width
 * @param {number} height - Image height
 * @param {number} gridSize - Grid size (e.g., 4 for 4x4 grid)
 * @returns {number[]}
 */
VectorSearchService.prototype.computeSpatialColorFeatures = function(data, width, height, gridSize) {
  const cellWidth = Math.floor(width / gridSize);
  const cellHeight = Math.floor(height / gridSize);
  const features = [];
  
  for (let gy = 0; gy < gridSize; gy++) {
    for (let gx = 0; gx < gridSize; gx++) {
      let sumR = 0, sumG = 0, sumB = 0, count = 0;
      
      const startY = gy * cellHeight;
      const endY = Math.min((gy + 1) * cellHeight, height);
      const startX = gx * cellWidth;
      const endX = Math.min((gx + 1) * cellWidth, width);
      
      for (let y = startY; y < endY; y++) {
        for (let x = startX; x < endX; x++) {
          const idx = (y * width + x) * 4;
          sumR += data[idx];
          sumG += data[idx + 1];
          sumB += data[idx + 2];
          count++;
        }
      }
      
      if (count > 0) {
        features.push(sumR / count / 255);
        features.push(sumG / count / 255);
        features.push(sumB / count / 255);
      } else {
        features.push(0, 0, 0);
      }
    }
  }
  
  return features;
};

/**
 * Compute texture features (variance and entropy)
 * @param {Uint8ClampedArray} data - Image pixel data
 * @returns {number[]}
 */
VectorSearchService.prototype.computeTextureFeatures = function(data) {
  // Convert to grayscale and compute statistics
  const grayValues = [];
  for (let i = 0; i < data.length; i += 4) {
    grayValues.push((data[i] + data[i + 1] + data[i + 2]) / 3);
  }
  
  // Compute mean
  const mean = grayValues.reduce((sum, v) => sum + v, 0) / grayValues.length;
  
  // Compute variance
  const variance = grayValues.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / grayValues.length;
  
  // Compute entropy
  const histogram = new Array(256).fill(0);
  for (const v of grayValues) {
    histogram[Math.floor(v)]++;
  }
  
  let entropy = 0;
  for (const count of histogram) {
    if (count > 0) {
      const p = count / grayValues.length;
      entropy -= p * Math.log2(p);
    }
  }
  
  return [
    variance / (255 * 255), // Normalized variance
    entropy / 8 // Normalized entropy (max is 8 for 256 bins)
  ];
};

/**
 * Convert Blob to data URL
 * @param {Blob} blob
 * @returns {Promise<string>}
 */
VectorSearchService.prototype.blobToDataUrl = function(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

/**
 * Index screenshot for visual search
 * @param {string} seedId
 * @param {Blob|string} screenshot - Screenshot blob or data URL
 * @returns {Promise<void>}
 */
VectorSearchService.prototype.indexScreenshot = async function(seedId, screenshot) {
  if (!seedId || !screenshot) {
    throw new Error('Seed ID and screenshot are required');
  }

  console.log(`[VectorSearch] Indexing screenshot for seed ${seedId}`);

  try {
    // Generate visual embedding
    const embedding = await this.generateScreenshotEmbedding(screenshot);
    
    // Store in vector index with special metadata
    await this.addVector(`screenshot_${seedId}`, embedding, {
      seedId: seedId,
      type: 'screenshot',
      timestamp: Date.now()
    });

    // Persist to database
    await this.persistVectorIndex(`screenshot_${seedId}`, embedding, {
      seedId: seedId,
      type: 'screenshot',
      timestamp: Date.now()
    });

    console.log(`[VectorSearch] Screenshot indexed for seed ${seedId}`);
  } catch (err) {
    console.error(`[VectorSearch] Failed to index screenshot for seed ${seedId}:`, err);
    throw err;
  }
};

/**
 * Search by visual similarity
 * @param {Blob|string} screenshot - Query screenshot blob or data URL
 * @param {Object} options - Search options
 * @returns {Promise<SearchResult[]>}
 */
VectorSearchService.prototype.searchByVisualSimilarity = async function(screenshot, options = {}) {
  const startTime = Date.now();
  
  const {
    limit = 10,
    threshold = 0.6,
    timeRange = null,
    domains = null
  } = options;

  try {
    console.log('[VectorSearch] Performing visual similarity search...');

    // Generate embedding for query screenshot
    const queryEmbedding = await this.generateScreenshotEmbedding(screenshot);
    
    // Search in vector index
    const candidates = this.knnSearch(queryEmbedding, limit * 3);
    
    // Filter for screenshot entries and apply filters
    await this.initDatabase();
    const results = [];

    for (const candidate of candidates) {
      // Only include screenshot entries
      if (!candidate.id.startsWith('screenshot_')) {
        continue;
      }

      const similarity = 1 - candidate.distance;
      
      // Apply similarity threshold
      if (similarity < threshold) {
        continue;
      }

      // Extract seed ID
      const seedId = candidate.id.replace('screenshot_', '');
      
      // Load seed data
      const seed = await this.db.getSeed(seedId);
      if (!seed) {
        continue;
      }

      // Apply filters
      if (timeRange && (seed.timestamp < timeRange.start || seed.timestamp > timeRange.end)) {
        continue;
      }

      if (domains && domains.length > 0) {
        if (!seed.metadata?.domain || !domains.includes(seed.metadata.domain)) {
          continue;
        }
      }

      results.push({
        seed,
        score: similarity,
        matchedFields: ['screenshot'],
        visualSimilarity: similarity
      });

      if (results.length >= limit) {
        break;
      }
    }

    const duration = Date.now() - startTime;
    console.log(`[VectorSearch] Visual search completed in ${duration}ms, found ${results.length} results`);

    return results;
  } catch (err) {
    console.error('[VectorSearch] Visual similarity search failed:', err);
    throw err;
  }
};

/**
 * Find visually similar pages to a given seed
 * @param {string} seedId
 * @param {number} limit
 * @returns {Promise<SearchResult[]>}
 */
VectorSearchService.prototype.findVisuallySimilar = async function(seedId, limit = 5) {
  const screenshotId = `screenshot_${seedId}`;
  const node = this.nodes.get(screenshotId);
  
  if (!node) {
    console.warn('[VectorSearch] Screenshot not found in index:', seedId);
    return [];
  }

  console.log(`[VectorSearch] Finding visually similar pages to seed ${seedId}`);

  // Use the screenshot's vector as query
  const candidates = this.knnSearch(node.vector, limit + 1); // +1 to exclude self

  await this.initDatabase();
  const results = [];

  for (const candidate of candidates) {
    // Skip the seed itself
    if (candidate.id === screenshotId) {
      continue;
    }

    // Only include screenshot entries
    if (!candidate.id.startsWith('screenshot_')) {
      continue;
    }

    // Extract seed ID
    const candidateSeedId = candidate.id.replace('screenshot_', '');
    const seed = await this.db.getSeed(candidateSeedId);
    
    if (!seed) {
      continue;
    }

    results.push({
      seed,
      score: 1 - candidate.distance,
      matchedFields: ['screenshot'],
      visualSimilarity: 1 - candidate.distance
    });

    if (results.length >= limit) {
      break;
    }
  }

  console.log(`[VectorSearch] Found ${results.length} visually similar pages`);
  return results;
};

console.log('[VectorSearch] Extended search methods loaded');


/**
 * Advanced Filtering System
 */

/**
 * Filter builder for complex queries
 */
class FilterBuilder {
  constructor() {
    this.filters = [];
    this.logic = 'AND'; // Default logic
  }

  /**
   * Add domain filter
   * @param {string|string[]} domains
   * @returns {FilterBuilder}
   */
  domain(domains) {
    const domainArray = Array.isArray(domains) ? domains : [domains];
    this.filters.push({
      type: 'domain',
      values: domainArray,
      operator: 'in'
    });
    return this;
  }

  /**
   * Add content type filter
   * @param {string|string[]} contentTypes
   * @returns {FilterBuilder}
   */
  contentType(contentTypes) {
    const typeArray = Array.isArray(contentTypes) ? contentTypes : [contentTypes];
    this.filters.push({
      type: 'contentType',
      values: typeArray,
      operator: 'in'
    });
    return this;
  }

  /**
   * Add tag filter
   * @param {string|string[]} tags
   * @returns {FilterBuilder}
   */
  tag(tags) {
    const tagArray = Array.isArray(tags) ? tags : [tags];
    this.filters.push({
      type: 'tag',
      values: tagArray,
      operator: 'in'
    });
    return this;
  }

  /**
   * Add time range filter
   * @param {number} start - Start timestamp
   * @param {number} end - End timestamp
   * @returns {FilterBuilder}
   */
  timeRange(start, end) {
    this.filters.push({
      type: 'timeRange',
      values: { start, end },
      operator: 'between'
    });
    return this;
  }

  /**
   * Add URL pattern filter
   * @param {string} pattern - Regex pattern
   * @returns {FilterBuilder}
   */
  urlPattern(pattern) {
    this.filters.push({
      type: 'urlPattern',
      values: pattern,
      operator: 'regex'
    });
    return this;
  }

  /**
   * Add title pattern filter
   * @param {string} pattern - Regex pattern
   * @returns {FilterBuilder}
   */
  titlePattern(pattern) {
    this.filters.push({
      type: 'titlePattern',
      values: pattern,
      operator: 'regex'
    });
    return this;
  }

  /**
   * Add custom filter function
   * @param {Function} fn - Filter function that takes a seed and returns boolean
   * @returns {FilterBuilder}
   */
  custom(fn) {
    this.filters.push({
      type: 'custom',
      values: fn,
      operator: 'function'
    });
    return this;
  }

  /**
   * Set logic operator for combining filters
   * @param {string} logic - 'AND' or 'OR'
   * @returns {FilterBuilder}
   */
  setLogic(logic) {
    if (logic !== 'AND' && logic !== 'OR') {
      throw new Error('Logic must be AND or OR');
    }
    this.logic = logic;
    return this;
  }

  /**
   * Build filter function
   * @returns {Function}
   */
  build() {
    if (this.filters.length === 0) {
      return () => true; // No filters, accept all
    }

    return (seed) => {
      const results = this.filters.map(filter => this.applyFilter(seed, filter));
      
      if (this.logic === 'AND') {
        return results.every(r => r);
      } else {
        return results.some(r => r);
      }
    };
  }

  /**
   * Apply single filter to seed
   * @param {Object} seed
   * @param {Object} filter
   * @returns {boolean}
   */
  applyFilter(seed, filter) {
    switch (filter.type) {
      case 'domain':
        return filter.values.some(domain => 
          seed.metadata?.domain?.includes(domain) || seed.url?.includes(domain)
        );
      
      case 'contentType':
        return filter.values.includes(seed.content?.contentType);
      
      case 'tag':
        return filter.values.some(tag => 
          seed.metadata?.tags?.includes(tag)
        );
      
      case 'timeRange':
        return seed.timestamp >= filter.values.start && 
               seed.timestamp <= filter.values.end;
      
      case 'urlPattern':
        const urlRegex = new RegExp(filter.values, 'i');
        return urlRegex.test(seed.url || '');
      
      case 'titlePattern':
        const titleRegex = new RegExp(filter.values, 'i');
        return titleRegex.test(seed.title || '');
      
      case 'custom':
        return filter.values(seed);
      
      default:
        return true;
    }
  }

  /**
   * Get filter summary
   * @returns {Object}
   */
  getSummary() {
    return {
      logic: this.logic,
      filterCount: this.filters.length,
      filters: this.filters.map(f => ({
        type: f.type,
        operator: f.operator
      }))
    };
  }
}

/**
 * Filter preset manager
 */
class FilterPresetManager {
  constructor() {
    this.presets = new Map();
    this.storageKey = 'filterPresets';
    this.loadPresets();
  }

  /**
   * Load presets from storage
   */
  async loadPresets() {
    try {
      const result = await chrome.storage.local.get([this.storageKey]);
      if (result[this.storageKey]) {
        const presets = JSON.parse(result[this.storageKey]);
        for (const [name, config] of Object.entries(presets)) {
          this.presets.set(name, config);
        }
        console.log(`[FilterPresets] Loaded ${this.presets.size} presets`);
      }
    } catch (err) {
      console.error('[FilterPresets] Failed to load presets:', err);
    }
  }

  /**
   * Save presets to storage
   */
  async savePresets() {
    try {
      const presets = {};
      for (const [name, config] of this.presets) {
        presets[name] = config;
      }
      await chrome.storage.local.set({
        [this.storageKey]: JSON.stringify(presets)
      });
      console.log(`[FilterPresets] Saved ${this.presets.size} presets`);
    } catch (err) {
      console.error('[FilterPresets] Failed to save presets:', err);
    }
  }

  /**
   * Save current filter as preset
   * @param {string} name - Preset name
   * @param {FilterBuilder} filterBuilder - Filter builder instance
   * @param {string} description - Optional description
   */
  async savePreset(name, filterBuilder, description = '') {
    if (!name || !filterBuilder) {
      throw new Error('Name and filter builder are required');
    }

    const config = {
      filters: filterBuilder.filters,
      logic: filterBuilder.logic,
      description,
      createdAt: Date.now()
    };

    this.presets.set(name, config);
    await this.savePresets();
    
    console.log(`[FilterPresets] Saved preset: ${name}`);
  }

  /**
   * Load preset by name
   * @param {string} name - Preset name
   * @returns {FilterBuilder|null}
   */
  loadPreset(name) {
    const config = this.presets.get(name);
    if (!config) {
      console.warn(`[FilterPresets] Preset not found: ${name}`);
      return null;
    }

    const builder = new FilterBuilder();
    builder.filters = [...config.filters];
    builder.logic = config.logic;
    
    console.log(`[FilterPresets] Loaded preset: ${name}`);
    return builder;
  }

  /**
   * Delete preset
   * @param {string} name - Preset name
   */
  async deletePreset(name) {
    if (this.presets.delete(name)) {
      await this.savePresets();
      console.log(`[FilterPresets] Deleted preset: ${name}`);
      return true;
    }
    return false;
  }

  /**
   * Get all preset names
   * @returns {string[]}
   */
  getPresetNames() {
    return Array.from(this.presets.keys());
  }

  /**
   * Get preset info
   * @param {string} name - Preset name
   * @returns {Object|null}
   */
  getPresetInfo(name) {
    const config = this.presets.get(name);
    if (!config) {
      return null;
    }

    return {
      name,
      description: config.description,
      filterCount: config.filters.length,
      logic: config.logic,
      createdAt: config.createdAt
    };
  }

  /**
   * Get all presets info
   * @returns {Object[]}
   */
  getAllPresetsInfo() {
    return Array.from(this.presets.keys()).map(name => this.getPresetInfo(name));
  }
}

// Create singleton instances
const filterPresetManager = new FilterPresetManager();

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.FilterBuilder = FilterBuilder;
  window.FilterPresetManager = filterPresetManager;
} else if (typeof self !== 'undefined') {
  self.FilterBuilder = FilterBuilder;
  self.FilterPresetManager = filterPresetManager;
}

/**
 * Extended VectorSearchService with advanced filtering
 */

/**
 * Search with advanced filters
 * @param {string} query - Search query
 * @param {FilterBuilder|Function} filter - Filter builder or filter function
 * @param {Object} options - Additional search options
 * @returns {Promise<SearchResult[]>}
 */
VectorSearchService.prototype.searchWithFilter = async function(query, filter, options = {}) {
  const startTime = Date.now();
  
  const {
    limit = 10,
    threshold = 0.7
  } = options;

  try {
    // Get filter function
    let filterFn;
    if (filter instanceof FilterBuilder) {
      filterFn = filter.build();
    } else if (typeof filter === 'function') {
      filterFn = filter;
    } else {
      throw new Error('Filter must be FilterBuilder instance or function');
    }

    // Perform base search
    const baseResults = await this.search(query, {
      limit: limit * 3, // Get more results for filtering
      threshold: threshold * 0.8
    });

    // Apply filter
    const filteredResults = baseResults.filter(result => filterFn(result.seed));

    // Limit results
    const finalResults = filteredResults.slice(0, limit);

    const duration = Date.now() - startTime;
    console.log(`[VectorSearch] Filtered search completed in ${duration}ms, found ${finalResults.length} results`);

    return finalResults;
  } catch (err) {
    console.error('[VectorSearch] Filtered search failed:', err);
    throw err;
  }
};

/**
 * Search using saved preset
 * @param {string} query - Search query
 * @param {string} presetName - Preset name
 * @param {Object} options - Additional search options
 * @returns {Promise<SearchResult[]>}
 */
VectorSearchService.prototype.searchWithPreset = async function(query, presetName, options = {}) {
  const filter = filterPresetManager.loadPreset(presetName);
  if (!filter) {
    throw new Error(`Preset not found: ${presetName}`);
  }

  return this.searchWithFilter(query, filter, options);
};

/**
 * Get available domains from indexed seeds
 * @returns {Promise<string[]>}
 */
VectorSearchService.prototype.getAvailableDomains = async function() {
  await this.initDatabase();
  const seeds = await this.db.getAllSeeds();
  
  const domains = new Set();
  for (const seed of seeds) {
    if (seed.metadata?.domain) {
      domains.add(seed.metadata.domain);
    } else if (seed.url) {
      try {
        const url = new URL(seed.url);
        domains.add(url.hostname);
      } catch (err) {
        // Invalid URL, skip
      }
    }
  }
  
  return Array.from(domains).sort();
};

/**
 * Get available content types from indexed seeds
 * @returns {Promise<string[]>}
 */
VectorSearchService.prototype.getAvailableContentTypes = async function() {
  await this.initDatabase();
  const seeds = await this.db.getAllSeeds();
  
  const types = new Set();
  for (const seed of seeds) {
    if (seed.content?.contentType) {
      types.add(seed.content.contentType);
    }
  }
  
  return Array.from(types).sort();
};

/**
 * Get available tags from indexed seeds
 * @returns {Promise<string[]>}
 */
VectorSearchService.prototype.getAvailableTags = async function() {
  await this.initDatabase();
  const seeds = await this.db.getAllSeeds();
  
  const tags = new Set();
  for (const seed of seeds) {
    if (seed.metadata?.tags && Array.isArray(seed.metadata.tags)) {
      seed.metadata.tags.forEach(tag => tags.add(tag));
    }
  }
  
  return Array.from(tags).sort();
};

/**
 * Create filter builder
 * @returns {FilterBuilder}
 */
VectorSearchService.prototype.createFilter = function() {
  return new FilterBuilder();
};

console.log('[VectorSearch] Advanced filtering loaded');
