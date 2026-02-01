// Recommendation Engine - Smart content recommendations and pattern detection

/**
 * Recommendation Engine Service
 * Provides related seeds, pattern detection, and proactive recommendations
 */
class RecommendationEngine {
  constructor() {
    this.db = null;
    this.vectorSearch = null;
    this.patterns = {
      topics: [],
      temporal: [],
      domains: []
    };
    this.lastPatternUpdate = 0;
    this.patternUpdateInterval = 5 * 60 * 1000; // Update patterns every 5 minutes
    
    console.log('[RecommendationEngine] Service initialized');
  }

  /**
   * Initialize services
   */
  async init() {
    try {
      // Initialize database
      this.db = window.DatabaseManager || new DatabaseManager();
      await this.db.init();

      // Initialize vector search
      this.vectorSearch = window.VectorSearchService;
      if (!this.vectorSearch) {
        throw new Error('VectorSearchService not available');
      }

      // Ensure vector index is built
      if (!this.vectorSearch.isIndexBuilt) {
        await this.vectorSearch.buildIndex();
      }

      console.log('[RecommendationEngine] Initialized successfully');
    } catch (err) {
      console.error('[RecommendationEngine] Initialization failed:', err);
      throw err;
    }
  }

  /**
   * Find related seeds using vector similarity
   * @param {string} seedId - Seed ID to find related seeds for
   * @param {number} limit - Maximum number of related seeds to return
   * @returns {Promise<Array<{seed: EnhancedSeed, score: number}>>}
   */
  async findRelatedSeeds(seedId, limit = 5) {
    try {
      await this.init();

      console.log(`[RecommendationEngine] Finding related seeds for ${seedId}`);

      // Use vector search to find similar seeds
      const results = await this.vectorSearch.findSimilar(seedId, limit);

      console.log(`[RecommendationEngine] Found ${results.length} related seeds`);

      return results.map(result => ({
        seed: result.seed,
        score: result.score,
        reason: 'Similar content'
      }));
    } catch (err) {
      console.error('[RecommendationEngine] Error finding related seeds:', err);
      return [];
    }
  }

  /**
   * Get recommendations for current seed with similarity scores
   * @param {string} seedId - Current seed ID
   * @returns {Promise<Array<{seed: EnhancedSeed, score: number, reason: string}>>}
   */
  async getRecommendations(seedId) {
    try {
      const relatedSeeds = await this.findRelatedSeeds(seedId, 5);
      
      // Add additional context to recommendations
      const recommendations = relatedSeeds.map(item => ({
        ...item,
        displayScore: Math.round(item.score * 100) + '%'
      }));

      return recommendations;
    } catch (err) {
      console.error('[RecommendationEngine] Error getting recommendations:', err);
      return [];
    }
  }

  /**
   * Update recommendations when viewing different seeds
   * @param {string} seedId - New seed being viewed
   * @returns {Promise<Array>}
   */
  async updateRecommendations(seedId) {
    console.log(`[RecommendationEngine] Updating recommendations for seed ${seedId}`);
    return await this.getRecommendations(seedId);
  }

  /**
   * Identify browsing patterns (topics, time, domains)
   * @returns {Promise<BrowsingPattern[]>}
   */
  async identifyPatterns() {
    try {
      await this.init();

      // Check if we need to update patterns
      const now = Date.now();
      if (now - this.lastPatternUpdate < this.patternUpdateInterval && this.patterns.topics.length > 0) {
        console.log('[RecommendationEngine] Using cached patterns');
        return this.getAllPatterns();
      }

      console.log('[RecommendationEngine] Analyzing browsing patterns...');

      // Get all seeds
      const seeds = await this.db.getAllSeeds();
      
      if (seeds.length === 0) {
        console.log('[RecommendationEngine] No seeds to analyze');
        return [];
      }

      // Detect different pattern types
      const topicPatterns = await this.detectTopicClusters(seeds);
      const temporalPatterns = await this.detectTemporalPatterns(seeds);
      const domainPatterns = await this.detectDomainPatterns(seeds);

      // Store patterns
      this.patterns = {
        topics: topicPatterns,
        temporal: temporalPatterns,
        domains: domainPatterns
      };
      this.lastPatternUpdate = now;

      console.log(`[RecommendationEngine] Found ${topicPatterns.length} topic patterns, ${temporalPatterns.length} temporal patterns, ${domainPatterns.length} domain patterns`);

      return this.getAllPatterns();
    } catch (err) {
      console.error('[RecommendationEngine] Error identifying patterns:', err);
      return [];
    }
  }

  /**
   * Detect topic clusters using K-means-like approach
   * @param {Array<EnhancedSeed>} seeds
   * @returns {Promise<BrowsingPattern[]>}
   */
  async detectTopicClusters(seeds) {
    const patterns = [];
    
    // Group seeds by content type
    const contentTypeGroups = {};
    seeds.forEach(seed => {
      const contentType = seed.content?.contentType || 'other';
      if (!contentTypeGroups[contentType]) {
        contentTypeGroups[contentType] = [];
      }
      contentTypeGroups[contentType].push(seed);
    });

    // Create patterns for significant content type groups
    for (const [contentType, groupSeeds] of Object.entries(contentTypeGroups)) {
      if (groupSeeds.length >= 3) { // Minimum 3 seeds to form a pattern
        patterns.push({
          type: 'topic',
          description: `${contentType} content`,
          frequency: groupSeeds.length,
          seeds: groupSeeds.map(s => s.id || s.url).slice(0, 10),
          metadata: { contentType }
        });
      }
    }

    // Group by domain for topic detection
    const domainGroups = {};
    seeds.forEach(seed => {
      const domain = seed.metadata?.domain || new URL(seed.url).hostname;
      if (!domainGroups[domain]) {
        domainGroups[domain] = [];
      }
      domainGroups[domain].push(seed);
    });

    // Create patterns for frequently visited domains
    for (const [domain, groupSeeds] of Object.entries(domainGroups)) {
      if (groupSeeds.length >= 5) { // Minimum 5 visits to be significant
        patterns.push({
          type: 'topic',
          description: `${domain} content`,
          frequency: groupSeeds.length,
          seeds: groupSeeds.map(s => s.id || s.url).slice(0, 10),
          metadata: { domain }
        });
      }
    }

    return patterns;
  }

  /**
   * Track temporal patterns (time of day, day of week)
   * @param {Array<EnhancedSeed>} seeds
   * @returns {Promise<BrowsingPattern[]>}
   */
  async detectTemporalPatterns(seeds) {
    const patterns = [];
    
    // Group by hour of day
    const hourGroups = {};
    seeds.forEach(seed => {
      const hour = new Date(seed.timestamp).getHours();
      if (!hourGroups[hour]) {
        hourGroups[hour] = [];
      }
      hourGroups[hour].push(seed);
    });

    // Find peak browsing hours
    const hourCounts = Object.entries(hourGroups).map(([hour, groupSeeds]) => ({
      hour: parseInt(hour),
      count: groupSeeds.length,
      seeds: groupSeeds
    })).sort((a, b) => b.count - a.count);

    if (hourCounts.length > 0) {
      const peakHour = hourCounts[0];
      if (peakHour.count >= 5) {
        const timeLabel = this.getTimeLabel(peakHour.hour);
        patterns.push({
          type: 'time',
          description: `Peak browsing during ${timeLabel}`,
          frequency: peakHour.count,
          seeds: peakHour.seeds.map(s => s.id || s.url).slice(0, 10),
          metadata: { hour: peakHour.hour, timeLabel }
        });
      }
    }

    // Group by day of week
    const dayGroups = {};
    seeds.forEach(seed => {
      const day = new Date(seed.timestamp).getDay();
      if (!dayGroups[day]) {
        dayGroups[day] = [];
      }
      dayGroups[day].push(seed);
    });

    // Find most active days
    const dayCounts = Object.entries(dayGroups).map(([day, groupSeeds]) => ({
      day: parseInt(day),
      count: groupSeeds.length,
      seeds: groupSeeds
    })).sort((a, b) => b.count - a.count);

    if (dayCounts.length > 0) {
      const peakDay = dayCounts[0];
      if (peakDay.count >= 10) {
        const dayLabel = this.getDayLabel(peakDay.day);
        patterns.push({
          type: 'time',
          description: `Most active on ${dayLabel}`,
          frequency: peakDay.count,
          seeds: peakDay.seeds.map(s => s.id || s.url).slice(0, 10),
          metadata: { day: peakDay.day, dayLabel }
        });
      }
    }

    return patterns;
  }

  /**
   * Detect domain patterns
   * @param {Array<EnhancedSeed>} seeds
   * @returns {Promise<BrowsingPattern[]>}
   */
  async detectDomainPatterns(seeds) {
    const patterns = [];
    
    // Group by domain
    const domainGroups = {};
    seeds.forEach(seed => {
      const domain = seed.metadata?.domain || new URL(seed.url).hostname;
      if (!domainGroups[domain]) {
        domainGroups[domain] = {
          count: 0,
          seeds: [],
          lastVisit: 0
        };
      }
      domainGroups[domain].count++;
      domainGroups[domain].seeds.push(seed);
      domainGroups[domain].lastVisit = Math.max(domainGroups[domain].lastVisit, seed.timestamp);
    });

    // Find frequently visited domains
    const domainCounts = Object.entries(domainGroups)
      .map(([domain, data]) => ({
        domain,
        count: data.count,
        seeds: data.seeds,
        lastVisit: data.lastVisit
      }))
      .sort((a, b) => b.count - a.count);

    // Create patterns for top domains
    domainCounts.slice(0, 5).forEach(domainData => {
      if (domainData.count >= 3) {
        patterns.push({
          type: 'domain',
          description: `Frequent visits to ${domainData.domain}`,
          frequency: domainData.count,
          seeds: domainData.seeds.map(s => s.id || s.url).slice(0, 10),
          metadata: { 
            domain: domainData.domain,
            lastVisit: domainData.lastVisit
          }
        });
      }
    });

    return patterns;
  }

  /**
   * Identify incomplete browsing sessions
   * @returns {Promise<Array<{query: string, seeds: Array}>>}
   */
  async identifyIncompleteSessions() {
    try {
      await this.init();

      const seeds = await this.db.getAllSeeds();
      const incompleteSessions = [];

      // Look for sequences of related seeds that might indicate incomplete research
      const recentSeeds = seeds
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, 50); // Look at last 50 seeds

      // Group seeds by time windows (30 minutes)
      const timeWindow = 30 * 60 * 1000;
      const sessions = [];
      let currentSession = [];

      recentSeeds.forEach((seed, index) => {
        if (currentSession.length === 0) {
          currentSession.push(seed);
        } else {
          const lastSeed = currentSession[currentSession.length - 1];
          const timeDiff = lastSeed.timestamp - seed.timestamp;
          
          if (timeDiff <= timeWindow) {
            currentSession.push(seed);
          } else {
            if (currentSession.length >= 3) {
              sessions.push([...currentSession]);
            }
            currentSession = [seed];
          }
        }
      });

      // Add last session if significant
      if (currentSession.length >= 3) {
        sessions.push(currentSession);
      }

      // Analyze sessions for incomplete patterns
      for (const session of sessions) {
        // Check if session has diverse content (research pattern)
        const domains = new Set(session.map(s => s.metadata?.domain || new URL(s.url).hostname));
        
        if (domains.size >= 3 && session.length >= 5) {
          // This looks like a research session
          incompleteSessions.push({
            seeds: session,
            pattern: 'research',
            suggestion: 'Continue researching this topic'
          });
        }
      }

      return incompleteSessions;
    } catch (err) {
      console.error('[RecommendationEngine] Error identifying incomplete sessions:', err);
      return [];
    }
  }

  /**
   * Get all patterns
   * @returns {BrowsingPattern[]}
   */
  getAllPatterns() {
    return [
      ...this.patterns.topics,
      ...this.patterns.temporal,
      ...this.patterns.domains
    ];
  }

  /**
   * Get time label for hour
   * @param {number} hour
   * @returns {string}
   */
  getTimeLabel(hour) {
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 21) return 'evening';
    return 'night';
  }

  /**
   * Get day label
   * @param {number} day
   * @returns {string}
   */
  getDayLabel(day) {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[day] || 'Unknown';
  }

  /**
   * Get proactive recommendations based on current browsing context
   * @param {Object} context - Current browsing context
   * @returns {Promise<Array<{type: string, title: string, description: string, seeds: Array, action: string}>>}
   */
  async getProactiveRecommendations(context = {}) {
    try {
      await this.init();

      const recommendations = [];

      // Get patterns if not already loaded
      if (this.patterns.topics.length === 0) {
        await this.identifyPatterns();
      }

      // Recommend based on current time patterns
      const currentHour = new Date().getHours();
      const timePatterns = this.patterns.temporal.filter(p => 
        p.metadata?.hour === currentHour
      );

      if (timePatterns.length > 0) {
        const pattern = timePatterns[0];
        recommendations.push({
          type: 'temporal',
          title: `Your ${pattern.metadata.timeLabel} routine`,
          description: `You usually browse ${pattern.frequency} pages during this time`,
          seeds: pattern.seeds.slice(0, 5),
          action: 'View similar content'
        });
      }

      // Recommend based on frequent domains
      const domainPatterns = this.patterns.domains
        .sort((a, b) => b.frequency - a.frequency)
        .slice(0, 3);

      domainPatterns.forEach(pattern => {
        recommendations.push({
          type: 'domain',
          title: `Continue exploring ${pattern.metadata.domain}`,
          description: `You've visited this site ${pattern.frequency} times`,
          seeds: pattern.seeds.slice(0, 5),
          action: 'View recent pages'
        });
      });

      // Recommend based on incomplete sessions
      const incompleteSessions = await this.identifyIncompleteSessions();
      
      incompleteSessions.slice(0, 2).forEach(session => {
        recommendations.push({
          type: 'incomplete',
          title: 'Continue your research',
          description: session.suggestion,
          seeds: session.seeds.map(s => s.id || s.url).slice(0, 5),
          action: 'Resume session'
        });
      });

      // Recommend based on topic clusters
      const topicPatterns = this.patterns.topics
        .sort((a, b) => b.frequency - a.frequency)
        .slice(0, 2);

      topicPatterns.forEach(pattern => {
        recommendations.push({
          type: 'topic',
          title: `Explore more ${pattern.description}`,
          description: `You have ${pattern.frequency} related pages`,
          seeds: pattern.seeds.slice(0, 5),
          action: 'View collection'
        });
      });

      console.log(`[RecommendationEngine] Generated ${recommendations.length} proactive recommendations`);

      return recommendations.slice(0, 5); // Limit to top 5 recommendations
    } catch (err) {
      console.error('[RecommendationEngine] Error getting proactive recommendations:', err);
      return [];
    }
  }

  /**
   * Generate search suggestions for incomplete sessions
   * @returns {Promise<string[]>}
   */
  async generateSearchSuggestions() {
    try {
      await this.init();

      const suggestions = [];

      // Get incomplete sessions
      const incompleteSessions = await this.identifyIncompleteSessions();

      // Generate suggestions based on session content
      for (const session of incompleteSessions.slice(0, 3)) {
        // Extract common keywords from session seeds
        const keywords = this.extractCommonKeywords(session.seeds);
        
        if (keywords.length > 0) {
          suggestions.push(`Find more about ${keywords.slice(0, 2).join(' and ')}`);
        }
      }

      // Add suggestions based on recent patterns
      if (this.patterns.topics.length > 0) {
        const topTopic = this.patterns.topics[0];
        suggestions.push(`Explore ${topTopic.description}`);
      }

      // Add time-based suggestions
      const recentSeeds = await this.db.getAllSeeds({ limit: 10 });
      if (recentSeeds.length > 0) {
        suggestions.push('What did I browse recently?');
        suggestions.push('Show me pages from this week');
      }

      return suggestions.slice(0, 5);
    } catch (err) {
      console.error('[RecommendationEngine] Error generating search suggestions:', err);
      return [];
    }
  }

  /**
   * Extract common keywords from seeds
   * @param {Array<EnhancedSeed>} seeds
   * @returns {string[]}
   */
  extractCommonKeywords(seeds) {
    const wordCounts = {};
    const stopWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
      'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'been',
      'be', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
      'could', 'should', 'may', 'might', 'can', 'this', 'that', 'these',
      'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'what', 'which',
      'who', 'when', 'where', 'why', 'how'
    ]);

    // Extract words from titles and summaries
    seeds.forEach(seed => {
      const text = `${seed.title} ${seed.content?.summary || ''}`.toLowerCase();
      const words = text.match(/\b[a-z]{3,}\b/g) || [];
      
      words.forEach(word => {
        if (!stopWords.has(word)) {
          wordCounts[word] = (wordCounts[word] || 0) + 1;
        }
      });
    });

    // Sort by frequency and return top keywords
    return Object.entries(wordCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([word]) => word);
  }

  /**
   * Use AI to generate smart search suggestions
   * @returns {Promise<string[]>}
   */
  async generateAISearchSuggestions() {
    try {
      // Check if AI service is available
      if (!window.AIService) {
        console.warn('[RecommendationEngine] AI service not available, using fallback');
        return await this.generateSearchSuggestions();
      }

      await this.init();

      // Get recent browsing context
      const recentSeeds = await this.db.getAllSeeds({ limit: 20 });
      const patterns = await this.identifyPatterns();

      // Build context for AI
      const context = {
        recentTopics: patterns.filter(p => p.type === 'topic').slice(0, 3),
        recentDomains: patterns.filter(p => p.type === 'domain').slice(0, 3),
        seedCount: recentSeeds.length
      };

      // Create prompt for AI
      const prompt = `Based on this browsing history context:
- Recent topics: ${context.recentTopics.map(t => t.description).join(', ')}
- Frequent sites: ${context.recentDomains.map(d => d.metadata.domain).join(', ')}
- Total pages: ${context.seedCount}

Generate 3 natural language search queries that would help the user explore their browsing history. Format as a simple list.`;

      try {
        const response = await window.AIService.prompt(prompt);
        
        // Parse AI response into suggestions
        const suggestions = response
          .split('\n')
          .filter(line => line.trim().length > 0)
          .map(line => line.replace(/^[-*•]\s*/, '').trim())
          .filter(line => line.length > 0)
          .slice(0, 5);

        if (suggestions.length > 0) {
          return suggestions;
        }
      } catch (aiErr) {
        console.warn('[RecommendationEngine] AI generation failed, using fallback:', aiErr);
      }

      // Fallback to non-AI suggestions
      return await this.generateSearchSuggestions();
    } catch (err) {
      console.error('[RecommendationEngine] Error generating AI search suggestions:', err);
      return [];
    }
  }
}

// Create singleton instance
const recommendationEngine = new RecommendationEngine();

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.RecommendationEngine = recommendationEngine;
}

console.log('[RecommendationEngine] Module loaded');
