// Activity Semantic Search Service - Semantic search for activity summaries

/**
 * Activity Semantic Search Service
 * Provides semantic search capabilities for activity records
 */
class ActivitySemanticSearchService {
  constructor() {
    this.db = null;
    this.embeddingService = null;
    this.vectorSearchService = null;
    this.filterService = null;
    this.activityEmbeddings = new Map(); // Cache for activity embeddings
    console.log('[ActivitySemanticSearch] Service initialized');
  }

  /**
   * Initialize services
   */
  async init() {
    const globalScope = typeof window !== 'undefined' ? window : self;
    
    // Initialize database
    if (!this.db) {
      this.db = globalScope.DatabaseManager || new DatabaseManager();
      await this.db.init();
    }
    
    // Initialize embedding service
    if (!this.embeddingService) {
      this.embeddingService = globalScope.EmbeddingService;
      if (!this.embeddingService) {
        throw new Error('EmbeddingService not available');
      }
    }
    
    // Initialize vector search service
    if (!this.vectorSearchService) {
      this.vectorSearchService = globalScope.VectorSearchService;
      if (!this.vectorSearchService) {
        throw new Error('VectorSearchService not available');
      }
    }
    
    // Initialize filter service
    if (!this.filterService) {
      this.filterService = globalScope.ActivityFilterService;
      if (!this.filterService) {
        throw new Error('ActivityFilterService not available');
      }
      await this.filterService.init();
    }
    
    console.log('[ActivitySemanticSearch] Services initialized');
  }

  /**
   * Generate embedding for an activity summary
   * @param {ActivityRecord} activity - Activity record
   * @returns {Promise<number[]>} - Embedding vector
   */
  async generateActivityEmbedding(activity) {
    if (!activity || !activity.id) {
      throw new Error('Valid activity with ID is required');
    }

    await this.init();

    // Check cache first
    const cacheKey = `activity_${activity.id}`;
    if (this.activityEmbeddings.has(cacheKey)) {
      console.log(`[ActivitySemanticSearch] Using cached embedding for activity ${activity.id}`);
      return this.activityEmbeddings.get(cacheKey);
    }

    // Prepare text for embedding
    const textParts = [];
    
    // Add title
    if (activity.title) {
      textParts.push(activity.title);
    }
    
    // Add summary text (highest priority)
    if (activity.summary?.text) {
      textParts.push(activity.summary.text);
    }
    
    // Add topics
    if (activity.topics && activity.topics.length > 0) {
      const topicTexts = activity.topics
        .slice(0, 5) // Top 5 topics
        .map(t => t.text)
        .join(', ');
      textParts.push(`Topics: ${topicTexts}`);
    }
    
    // Add media titles
    if (activity.media && activity.media.length > 0) {
      const mediaTitles = activity.media
        .map(m => m.title)
        .filter(Boolean)
        .slice(0, 3) // Top 3 media items
        .join(', ');
      if (mediaTitles) {
        textParts.push(`Media: ${mediaTitles}`);
      }
    }
    
    // Add intent type
    if (activity.intent?.type) {
      textParts.push(`Activity type: ${activity.intent.type}`);
    }
    
    // Combine all parts
    const combinedText = textParts.join(' ').trim();
    
    if (!combinedText) {
      throw new Error('No text content available for embedding');
    }

    console.log(`[ActivitySemanticSearch] Generating embedding for activity ${activity.id}`);
    
    // Generate embedding
    const embedding = await this.embeddingService.generateEmbedding(combinedText);
    
    // Cache the embedding
    this.activityEmbeddings.set(cacheKey, embedding);
    
    // Store in vector index
    await this.storeActivityEmbedding(activity.id, embedding, activity);
    
    return embedding;
  }

  /**
   * Store activity embedding in vector index
   * @param {number} activityId - Activity ID
   * @param {number[]} embedding - Embedding vector
   * @param {ActivityRecord} activity - Activity record
   * @returns {Promise<void>}
   */
  async storeActivityEmbedding(activityId, embedding, activity) {
    await this.init();
    
    const vectorId = `activity_${activityId}`;
    
    // Prepare metadata
    const metadata = {
      activityId: activityId,
      type: 'activity',
      timestamp: activity.startTime || Date.now(),
      domain: activity.domain || '',
      activityType: activity.intent?.type || 'unknown',
      url: activity.url || ''
    };
    
    // Add to vector index
    await this.vectorSearchService.addVector(vectorId, embedding, metadata);
    
    // Persist to database
    await this.vectorSearchService.persistVectorIndex(vectorId, embedding, metadata);
    
    console.log(`[ActivitySemanticSearch] Stored embedding for activity ${activityId}`);
  }

  /**
   * Generate embeddings for multiple activities in batch
   * @param {ActivityRecord[]} activities - Array of activities
   * @returns {Promise<{success: number, failed: number, errors: Object}>}
   */
  async batchGenerateActivityEmbeddings(activities) {
    if (!Array.isArray(activities) || activities.length === 0) {
      throw new Error('Activities must be a non-empty array');
    }

    console.log(`[ActivitySemanticSearch] Batch generating embeddings for ${activities.length} activities`);

    let success = 0;
    let failed = 0;
    const errors = {};

    // Process in batches of 5 for concurrency control
    const batchSize = 5;
    for (let i = 0; i < activities.length; i += batchSize) {
      const batch = activities.slice(i, i + batchSize);
      const promises = batch.map(async (activity) => {
        try {
          await this.generateActivityEmbedding(activity);
          return { success: true, activityId: activity.id };
        } catch (err) {
          console.error(`[ActivitySemanticSearch] Failed to generate embedding for activity ${activity.id}:`, err);
          return { success: false, activityId: activity.id, error: err.message };
        }
      });

      const results = await Promise.all(promises);
      
      for (const result of results) {
        if (result.success) {
          success++;
        } else {
          failed++;
          errors[result.activityId] = result.error;
        }
      }
    }

    console.log(`[ActivitySemanticSearch] Batch complete: ${success} successful, ${failed} failed`);
    
    return { success, failed, errors };
  }

  /**
   * Get or generate embedding for an activity
   * @param {number} activityId - Activity ID
   * @returns {Promise<number[]|null>}
   */
  async getActivityEmbedding(activityId) {
    await this.init();
    
    // Check cache
    const cacheKey = `activity_${activityId}`;
    if (this.activityEmbeddings.has(cacheKey)) {
      return this.activityEmbeddings.get(cacheKey);
    }
    
    // Check vector index
    const vectorId = `activity_${activityId}`;
    const node = this.vectorSearchService.nodes.get(vectorId);
    if (node) {
      this.activityEmbeddings.set(cacheKey, node.vector);
      return node.vector;
    }
    
    // Generate new embedding
    const activity = await this.db.getActivity(activityId);
    if (!activity) {
      console.warn(`[ActivitySemanticSearch] Activity ${activityId} not found`);
      return null;
    }
    
    return await this.generateActivityEmbedding(activity);
  }

  /**
   * Clear embedding cache
   */
  clearCache() {
    this.activityEmbeddings.clear();
    console.log('[ActivitySemanticSearch] Cache cleared');
  }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.ActivitySemanticSearchService = new ActivitySemanticSearchService();
} else if (typeof self !== 'undefined') {
  self.ActivitySemanticSearchService = new ActivitySemanticSearchService();
}

console.log('[ActivitySemanticSearch] Module loaded');

/**
 * Semantic search for activities
 * @param {string} query - Search query text
 * @param {Object} options - Search options
 * @returns {Promise<ActivitySearchResult[]>}
 */
ActivitySemanticSearchService.prototype.semanticSearch = async function(query, options = {}) {
  const startTime = Date.now();
  
  await this.init();
  
  const {
    limit = 10,
    threshold = 0.7,
    activityType = null,
    timeRange = null,
    domains = null,
    topics = null
  } = options;

  try {
    console.log(`[ActivitySemanticSearch] Performing semantic search for: "${query}"`);
    
    // Generate query embedding
    const queryEmbedding = await this.embeddingService.generateEmbedding(query);
    
    // Normalize query embedding
    const normalizedQuery = this.vectorSearchService.normalizeVector(queryEmbedding);
    
    // Search in vector index for activity entries
    const candidates = this.vectorSearchService.knnSearch(normalizedQuery, limit * 3);
    
    // Filter for activity entries only
    const activityCandidates = candidates.filter(c => c.id.startsWith('activity_'));
    
    // Load activities and apply filters
    const results = [];
    
    for (const candidate of activityCandidates) {
      // Calculate similarity score (1 - distance)
      const similarity = 1 - candidate.distance;
      
      // Apply similarity threshold
      if (similarity < threshold) {
        continue;
      }
      
      // Extract activity ID
      const activityId = parseInt(candidate.id.replace('activity_', ''));
      
      // Load activity
      const activity = await this.db.getActivity(activityId);
      if (!activity) {
        continue;
      }
      
      // Apply filters
      if (activityType && activity.intent?.type !== activityType) {
        continue;
      }
      
      if (timeRange) {
        if (activity.startTime < timeRange.start || activity.startTime > timeRange.end) {
          continue;
        }
      }
      
      if (domains && domains.length > 0) {
        if (!activity.domain || !domains.includes(activity.domain)) {
          continue;
        }
      }
      
      if (topics && topics.length > 0) {
        const activityTopics = (activity.topicStrings || []).map(t => t.toLowerCase());
        const hasMatchingTopic = topics.some(t => activityTopics.includes(t.toLowerCase()));
        if (!hasMatchingTopic) {
          continue;
        }
      }
      
      results.push({
        activity,
        score: similarity,
        matchType: 'semantic',
        matchedFields: ['summary', 'topics']
      });
      
      if (results.length >= limit) {
        break;
      }
    }
    
    const duration = Date.now() - startTime;
    console.log(`[ActivitySemanticSearch] Semantic search completed in ${duration}ms, found ${results.length} results`);
    
    return results;
  } catch (err) {
    console.error('[ActivitySemanticSearch] Semantic search failed:', err);
    throw err;
  }
};

/**
 * Combine semantic search with keyword search
 * @param {string} query - Search query text
 * @param {Object} options - Search options
 * @returns {Promise<ActivitySearchResult[]>}
 */
ActivitySemanticSearchService.prototype.hybridSearch = async function(query, options = {}) {
  const startTime = Date.now();
  
  await this.init();
  
  const {
    limit = 10,
    threshold = 0.7,
    semanticWeight = 0.7,
    keywordWeight = 0.3,
    activityType = null,
    timeRange = null,
    domains = null,
    topics = null
  } = options;

  try {
    console.log(`[ActivitySemanticSearch] Performing hybrid search for: "${query}"`);
    
    // Perform semantic search
    const semanticResults = await this.semanticSearch(query, {
      limit: limit * 2,
      threshold: threshold * 0.8,
      activityType,
      timeRange,
      domains,
      topics
    });
    
    // Perform keyword search
    const keywordResults = await this.db.searchActivities(query, {
      limit: limit * 2,
      activityType,
      startTime: timeRange?.start,
      endTime: timeRange?.end,
      domains,
      topics
    });
    
    // Combine results with weighted scoring
    const combinedScores = new Map();
    
    // Add semantic search scores
    for (const result of semanticResults) {
      const activityId = result.activity.id;
      combinedScores.set(activityId, {
        activity: result.activity,
        semanticScore: result.score,
        keywordScore: 0,
        matchedFields: new Set(result.matchedFields)
      });
    }
    
    // Add keyword search scores
    for (const activity of keywordResults) {
      const activityId = activity.id;
      if (combinedScores.has(activityId)) {
        const existing = combinedScores.get(activityId);
        existing.keywordScore = 0.8; // Normalize keyword match
        existing.matchedFields.add('keyword');
      } else {
        combinedScores.set(activityId, {
          activity,
          semanticScore: 0,
          keywordScore: 0.8,
          matchedFields: new Set(['keyword'])
        });
      }
    }
    
    // Calculate combined scores
    const results = [];
    
    for (const [activityId, data] of combinedScores) {
      // Weighted combination
      const combinedScore = (data.semanticScore * semanticWeight) + (data.keywordScore * keywordWeight);
      
      results.push({
        activity: data.activity,
        score: combinedScore,
        matchType: 'hybrid',
        matchedFields: Array.from(data.matchedFields),
        semanticScore: data.semanticScore,
        keywordScore: data.keywordScore
      });
    }
    
    // Sort by combined score
    results.sort((a, b) => b.score - a.score);
    
    // Limit results
    const finalResults = results.slice(0, limit);
    
    const duration = Date.now() - startTime;
    console.log(`[ActivitySemanticSearch] Hybrid search completed in ${duration}ms, found ${finalResults.length} results`);
    
    return finalResults;
  } catch (err) {
    console.error('[ActivitySemanticSearch] Hybrid search failed:', err);
    throw err;
  }
};

/**
 * Calculate cosine similarity between two vectors
 * @param {number[]} vec1
 * @param {number[]} vec2
 * @returns {number}
 */
ActivitySemanticSearchService.prototype.cosineSimilarity = function(vec1, vec2) {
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
 * Rank search results by relevance, recency, and engagement
 * @param {ActivitySearchResult[]} results - Search results
 * @param {Object} options - Ranking options
 * @returns {ActivitySearchResult[]}
 */
ActivitySemanticSearchService.prototype.rankResults = function(results, options = {}) {
  const {
    relevanceWeight = 0.5,
    recencyWeight = 0.3,
    engagementWeight = 0.2,
    recencyDecayDays = 30
  } = options;

  const now = Date.now();
  const oneDayMs = 24 * 60 * 60 * 1000;

  // Calculate ranking scores for each result
  const rankedResults = results.map(result => {
    const activity = result.activity;
    
    // 1. Relevance score (from semantic/keyword match)
    const relevanceScore = result.score || 0;
    
    // 2. Recency score (exponential decay)
    const ageInDays = (now - activity.startTime) / oneDayMs;
    const recencyScore = Math.exp(-ageInDays / recencyDecayDays);
    
    // 3. Engagement score (normalized)
    let engagementScore = 0;
    if (activity.engagement) {
      const scrollScore = (activity.engagement.scrollDepth || 0) / 100;
      const timeScore = Math.min((activity.engagement.timeOnPage || 0) / 300000, 1); // 5 min max
      const interactionScore = Math.min((activity.engagement.interactionCount || 0) / 20, 1); // 20 interactions max
      
      engagementScore = (scrollScore * 0.3) + (timeScore * 0.4) + (interactionScore * 0.3);
    }
    
    // Calculate final ranking score
    const rankingScore = 
      (relevanceScore * relevanceWeight) +
      (recencyScore * recencyWeight) +
      (engagementScore * engagementWeight);
    
    return {
      ...result,
      rankingScore,
      relevanceScore,
      recencyScore,
      engagementScore
    };
  });

  // Sort by ranking score (descending)
  rankedResults.sort((a, b) => b.rankingScore - a.rankingScore);

  console.log(`[ActivitySemanticSearch] Ranked ${rankedResults.length} results`);
  
  return rankedResults;
};

/**
 * Search with automatic ranking
 * @param {string} query - Search query text
 * @param {Object} options - Search options
 * @returns {Promise<ActivitySearchResult[]>}
 */
ActivitySemanticSearchService.prototype.searchWithRanking = async function(query, options = {}) {
  const {
    limit = 10,
    threshold = 0.7,
    useHybrid = true,
    rankingOptions = {},
    ...searchOptions
  } = options;

  // Perform search (hybrid or semantic only)
  let results;
  if (useHybrid) {
    results = await this.hybridSearch(query, {
      limit: limit * 2, // Get more results for ranking
      threshold,
      ...searchOptions
    });
  } else {
    results = await this.semanticSearch(query, {
      limit: limit * 2,
      threshold,
      ...searchOptions
    });
  }

  // Rank results
  const rankedResults = this.rankResults(results, rankingOptions);

  // Limit to requested number
  return rankedResults.slice(0, limit);
};

/**
 * Find similar activities to a given activity
 * @param {number} activityId - Activity ID
 * @param {Object} options - Search options
 * @returns {Promise<ActivitySearchResult[]>}
 */
ActivitySemanticSearchService.prototype.findSimilarActivities = async function(activityId, options = {}) {
  await this.init();
  
  const {
    limit = 5,
    threshold = 0.6
  } = options;

  try {
    console.log(`[ActivitySemanticSearch] Finding similar activities to ${activityId}`);
    
    // Get the activity's embedding
    const embedding = await this.getActivityEmbedding(activityId);
    if (!embedding) {
      console.warn(`[ActivitySemanticSearch] No embedding found for activity ${activityId}`);
      return [];
    }
    
    // Search for similar activities
    const vectorId = `activity_${activityId}`;
    const candidates = this.vectorSearchService.knnSearch(embedding, limit + 1); // +1 to exclude self
    
    // Filter and load activities
    const results = [];
    
    for (const candidate of candidates) {
      // Skip the activity itself
      if (candidate.id === vectorId) {
        continue;
      }
      
      // Only include activity entries
      if (!candidate.id.startsWith('activity_')) {
        continue;
      }
      
      const similarity = 1 - candidate.distance;
      
      // Apply threshold
      if (similarity < threshold) {
        continue;
      }
      
      // Extract activity ID
      const candidateActivityId = parseInt(candidate.id.replace('activity_', ''));
      
      // Load activity
      const activity = await this.db.getActivity(candidateActivityId);
      if (!activity) {
        continue;
      }
      
      results.push({
        activity,
        score: similarity,
        matchType: 'similar',
        matchedFields: ['content']
      });
      
      if (results.length >= limit) {
        break;
      }
    }
    
    // Rank results
    const rankedResults = this.rankResults(results);
    
    console.log(`[ActivitySemanticSearch] Found ${rankedResults.length} similar activities`);
    
    return rankedResults;
  } catch (err) {
    console.error('[ActivitySemanticSearch] Find similar activities failed:', err);
    throw err;
  }
};

/**
 * Extract relevant snippets from activity content
 * @param {ActivityRecord} activity - Activity record
 * @param {string} query - Search query
 * @param {Object} options - Snippet options
 * @returns {Object} - Snippets with highlights
 */
ActivitySemanticSearchService.prototype.extractSnippets = function(activity, query, options = {}) {
  const {
    snippetLength = 150,
    contextLength = 50,
    maxSnippets = 3
  } = options;

  const snippets = [];
  const queryTerms = this.extractQueryTerms(query);
  
  // Extract from summary
  if (activity.summary?.text) {
    const summarySnippets = this.findMatchingSnippets(
      activity.summary.text,
      queryTerms,
      snippetLength,
      contextLength
    );
    snippets.push(...summarySnippets.map(s => ({ ...s, source: 'summary' })));
  }
  
  // Extract from content
  if (activity.content?.text) {
    const contentSnippets = this.findMatchingSnippets(
      activity.content.text,
      queryTerms,
      snippetLength,
      contextLength
    );
    snippets.push(...contentSnippets.map(s => ({ ...s, source: 'content' })));
  }
  
  // Extract from topics
  if (activity.topics && activity.topics.length > 0) {
    const topicText = activity.topics.map(t => t.text).join(', ');
    const topicSnippets = this.findMatchingSnippets(
      topicText,
      queryTerms,
      snippetLength,
      contextLength
    );
    snippets.push(...topicSnippets.map(s => ({ ...s, source: 'topics' })));
  }
  
  // Sort by relevance (number of matches)
  snippets.sort((a, b) => b.matches.length - a.matches.length);
  
  // Limit to max snippets
  return snippets.slice(0, maxSnippets);
};

/**
 * Find matching snippets in text
 * @param {string} text - Text to search
 * @param {string[]} queryTerms - Query terms
 * @param {number} snippetLength - Snippet length
 * @param {number} contextLength - Context length around match
 * @returns {Array} - Matching snippets
 */
ActivitySemanticSearchService.prototype.findMatchingSnippets = function(text, queryTerms, snippetLength, contextLength) {
  const snippets = [];
  const lowerText = text.toLowerCase();
  
  for (const term of queryTerms) {
    const lowerTerm = term.toLowerCase();
    let index = lowerText.indexOf(lowerTerm);
    
    while (index !== -1) {
      // Calculate snippet boundaries
      const start = Math.max(0, index - contextLength);
      const end = Math.min(text.length, index + term.length + contextLength);
      
      // Extract snippet
      let snippet = text.substring(start, end);
      
      // Add ellipsis if truncated
      if (start > 0) {
        snippet = '...' + snippet;
      }
      if (end < text.length) {
        snippet = snippet + '...';
      }
      
      // Find all matches in this snippet
      const matches = [];
      for (const t of queryTerms) {
        const regex = new RegExp(`\\b${this.escapeRegex(t)}\\b`, 'gi');
        let match;
        while ((match = regex.exec(snippet)) !== null) {
          matches.push({
            term: t,
            start: match.index,
            end: match.index + match[0].length
          });
        }
      }
      
      if (matches.length > 0) {
        snippets.push({
          text: snippet,
          matches,
          originalStart: start,
          originalEnd: end
        });
      }
      
      // Find next occurrence
      index = lowerText.indexOf(lowerTerm, index + 1);
    }
  }
  
  // Remove duplicate snippets
  const uniqueSnippets = [];
  const seen = new Set();
  
  for (const snippet of snippets) {
    const key = `${snippet.originalStart}-${snippet.originalEnd}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueSnippets.push(snippet);
    }
  }
  
  return uniqueSnippets;
};

/**
 * Highlight matching terms in text
 * @param {string} text - Text to highlight
 * @param {string} query - Search query
 * @param {Object} options - Highlight options
 * @returns {string} - Text with HTML highlights
 */
ActivitySemanticSearchService.prototype.highlightMatches = function(text, query, options = {}) {
  const {
    highlightTag = 'mark',
    highlightClass = 'search-highlight'
  } = options;

  const queryTerms = this.extractQueryTerms(query);
  let highlightedText = text;
  
  // Sort terms by length (longest first) to avoid partial replacements
  queryTerms.sort((a, b) => b.length - a.length);
  
  for (const term of queryTerms) {
    const regex = new RegExp(`\\b(${this.escapeRegex(term)})\\b`, 'gi');
    highlightedText = highlightedText.replace(
      regex,
      `<${highlightTag} class="${highlightClass}">$1</${highlightTag}>`
    );
  }
  
  return highlightedText;
};

/**
 * Extract query terms from search query
 * @param {string} query - Search query
 * @returns {string[]} - Query terms
 */
ActivitySemanticSearchService.prototype.extractQueryTerms = function(query) {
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
 * Escape special regex characters
 * @param {string} str - String to escape
 * @returns {string} - Escaped string
 */
ActivitySemanticSearchService.prototype.escapeRegex = function(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/**
 * Add highlighting to search results
 * @param {ActivitySearchResult[]} results - Search results
 * @param {string} query - Search query
 * @param {Object} options - Highlight options
 * @returns {ActivitySearchResult[]} - Results with highlights
 */
ActivitySemanticSearchService.prototype.addHighlights = function(results, query, options = {}) {
  return results.map(result => {
    const activity = result.activity;
    
    // Extract snippets
    const snippets = this.extractSnippets(activity, query, options);
    
    // Highlight summary
    let highlightedSummary = activity.summary?.text || '';
    if (highlightedSummary) {
      highlightedSummary = this.highlightMatches(highlightedSummary, query, options);
    }
    
    // Highlight title
    let highlightedTitle = activity.title || '';
    if (highlightedTitle) {
      highlightedTitle = this.highlightMatches(highlightedTitle, query, options);
    }
    
    return {
      ...result,
      highlights: {
        title: highlightedTitle,
        summary: highlightedSummary,
        snippets
      }
    };
  });
};

/**
 * Search with highlights
 * @param {string} query - Search query text
 * @param {Object} options - Search options
 * @returns {Promise<ActivitySearchResult[]>}
 */
ActivitySemanticSearchService.prototype.searchWithHighlights = async function(query, options = {}) {
  // Perform search with ranking
  const results = await this.searchWithRanking(query, options);
  
  // Add highlights
  const highlightedResults = this.addHighlights(results, query, options);
  
  return highlightedResults;
};

/**
 * Search with filters applied
 * @param {string} query - Search query text
 * @param {Object} options - Search and filter options
 * @param {Object} options.filters - Filter configuration
 * @param {string|string[]} options.filters.activityType - Activity type filter
 * @param {Object} options.filters.dateRange - Date range filter {start, end}
 * @param {string|string[]} options.filters.topics - Topic filter
 * @param {string|string[]} options.filters.domains - Domain filter
 * @returns {Promise<ActivitySearchResult[]>}
 */
ActivitySemanticSearchService.prototype.searchWithFilters = async function(query, options = {}) {
  const startTime = Date.now();
  
  await this.init();
  
  const {
    filters = {},
    limit = 10,
    threshold = 0.7,
    useHybrid = true,
    rankingOptions = {},
    includeHighlights = false
  } = options;

  try {
    console.log(`[ActivitySemanticSearch] Performing filtered search for: "${query}"`);
    console.log('[ActivitySemanticSearch] Filters:', JSON.stringify(filters));
    
    // Validate filters
    const validation = this.filterService.validateFilters(filters);
    if (!validation.valid) {
      throw new Error(`Invalid filters: ${validation.errors.join(', ')}`);
    }
    
    // Perform search (hybrid or semantic only)
    let results;
    if (useHybrid) {
      results = await this.hybridSearch(query, {
        limit: limit * 3, // Get more results before filtering
        threshold,
        // Pass filters to search for optimization
        activityType: filters.activityType,
        timeRange: filters.dateRange,
        domains: filters.domains,
        topics: filters.topics
      });
    } else {
      results = await this.semanticSearch(query, {
        limit: limit * 3,
        threshold,
        activityType: filters.activityType,
        timeRange: filters.dateRange,
        domains: filters.domains,
        topics: filters.topics
      });
    }
    
    console.log(`[ActivitySemanticSearch] Search returned ${results.length} results before filtering`);
    
    // Extract activities from results
    const activities = results.map(r => r.activity);
    
    // Apply filters to ensure all criteria are met
    const filteredActivities = this.filterService.applyFilters(activities, filters);
    
    console.log(`[ActivitySemanticSearch] After filtering: ${filteredActivities.length} results`);
    
    // Reconstruct results with filtered activities
    const filteredResults = results.filter(r => 
      filteredActivities.some(a => a.id === r.activity.id)
    );
    
    // Rank results
    const rankedResults = this.rankResults(filteredResults, rankingOptions);
    
    // Limit to requested number
    let finalResults = rankedResults.slice(0, limit);
    
    // Add highlights if requested
    if (includeHighlights) {
      finalResults = this.addHighlights(finalResults, query, options);
    }
    
    const duration = Date.now() - startTime;
    console.log(`[ActivitySemanticSearch] Filtered search completed in ${duration}ms, found ${finalResults.length} results`);
    
    return finalResults;
  } catch (err) {
    console.error('[ActivitySemanticSearch] Filtered search failed:', err);
    throw err;
  }
};

/**
 * Get all activities with filters applied (no search query)
 * @param {Object} options - Filter options
 * @param {Object} options.filters - Filter configuration
 * @param {number} options.limit - Maximum number of results
 * @param {string} options.sortBy - Sort field (timestamp, engagement, etc.)
 * @param {string} options.sortOrder - Sort order (asc, desc)
 * @returns {Promise<ActivityRecord[]>}
 */
ActivitySemanticSearchService.prototype.getFilteredActivities = async function(options = {}) {
  const startTime = Date.now();
  
  await this.init();
  
  const {
    filters = {},
    limit = 50,
    sortBy = 'timestamp',
    sortOrder = 'desc'
  } = options;

  try {
    console.log('[ActivitySemanticSearch] Getting filtered activities');
    console.log('[ActivitySemanticSearch] Filters:', JSON.stringify(filters));
    
    // Validate filters
    const validation = this.filterService.validateFilters(filters);
    if (!validation.valid) {
      throw new Error(`Invalid filters: ${validation.errors.join(', ')}`);
    }
    
    // Get all activities from database with basic filters
    const dbOptions = {
      limit: limit * 2, // Get more for filtering
      activityType: filters.activityType,
      startTime: filters.dateRange?.start,
      endTime: filters.dateRange?.end,
      domains: filters.domains
    };
    
    const activities = await this.db.getAllActivities(dbOptions);
    
    console.log(`[ActivitySemanticSearch] Retrieved ${activities.length} activities from database`);
    
    // Apply all filters
    const filteredActivities = this.filterService.applyFilters(activities, filters);
    
    console.log(`[ActivitySemanticSearch] After filtering: ${filteredActivities.length} activities`);
    
    // Sort activities
    filteredActivities.sort((a, b) => {
      let aValue, bValue;
      
      switch (sortBy) {
        case 'timestamp':
          aValue = a.startTime || 0;
          bValue = b.startTime || 0;
          break;
        case 'engagement':
          aValue = a.engagement?.timeOnPage || 0;
          bValue = b.engagement?.timeOnPage || 0;
          break;
        case 'scrollDepth':
          aValue = a.engagement?.scrollDepth || 0;
          bValue = b.engagement?.scrollDepth || 0;
          break;
        case 'interactions':
          aValue = a.engagement?.interactionCount || 0;
          bValue = b.engagement?.interactionCount || 0;
          break;
        default:
          aValue = a.startTime || 0;
          bValue = b.startTime || 0;
      }
      
      return sortOrder === 'desc' ? bValue - aValue : aValue - bValue;
    });
    
    // Limit results
    const finalResults = filteredActivities.slice(0, limit);
    
    const duration = Date.now() - startTime;
    console.log(`[ActivitySemanticSearch] Get filtered activities completed in ${duration}ms, found ${finalResults.length} results`);
    
    return finalResults;
  } catch (err) {
    console.error('[ActivitySemanticSearch] Get filtered activities failed:', err);
    throw err;
  }
};

/**
 * Get available filter options from current activities
 * @returns {Promise<Object>} - Available filter values
 */
ActivitySemanticSearchService.prototype.getAvailableFilters = async function() {
  await this.init();
  
  try {
    // Get all activities
    const activities = await this.db.getAllActivities({ limit: 10000 });
    
    // Get available filters
    const availableFilters = this.filterService.getAvailableFilters(activities);
    
    // Add preset date ranges
    availableFilters.presetDateRanges = this.filterService.getPresetDateRanges();
    
    console.log('[ActivitySemanticSearch] Available filters:', availableFilters);
    
    return availableFilters;
  } catch (err) {
    console.error('[ActivitySemanticSearch] Get available filters failed:', err);
    throw err;
  }
};
