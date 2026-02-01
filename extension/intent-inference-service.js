/**
 * Intent Inference Service
 * 
 * Infers user intent from browsing activity by analyzing:
 * - Search queries from referrers
 * - Behavioral signals (time, scroll, interactions)
 * - Focus area content
 * 
 * Requirements: 4.1, 4.3, 4.4
 */

class IntentInferenceService {
  constructor() {
    // Search engine patterns
    this.searchEngines = [
      { name: 'google', pattern: /google\.(com|co\.|[a-z]{2})/, params: ['q', 'query'] },
      { name: 'bing', pattern: /bing\.com/, params: ['q'] },
      { name: 'yahoo', pattern: /yahoo\.com/, params: ['p'] },
      { name: 'duckduckgo', pattern: /duckduckgo\.com/, params: ['q'] },
      { name: 'baidu', pattern: /baidu\.com/, params: ['wd'] },
      { name: 'yandex', pattern: /yandex\.(com|ru)/, params: ['text'] }
    ];

    // Activity type classification rules
    this.activityTypes = {
      entertainment: {
        signals: ['mediaFocused', 'lowScroll', 'lowInteraction'],
        keywords: ['watch', 'video', 'music', 'game', 'play']
      },
      research: {
        signals: ['deepEngagement', 'highScroll', 'fromSearch'],
        keywords: ['how', 'what', 'why', 'guide', 'tutorial', 'learn']
      },
      shopping: {
        signals: ['interactionHeavy', 'mediumScroll', 'multipleVisits'],
        keywords: ['buy', 'price', 'cart', 'shop', 'product', 'review']
      },
      reading: {
        signals: ['mediumEngagement', 'highScroll', 'lowInteraction'],
        keywords: ['article', 'blog', 'news', 'story', 'post']
      },
      browsing: {
        signals: ['quickBounce', 'lowScroll', 'lowInteraction'],
        keywords: []
      }
    };
  }

  /**
   * Extract search query from referrer URL
   * Requirement 4.1: Parse referrer URLs for search engines, extract query parameters
   */
  extractSearchQuery(referrer) {
    if (!referrer) {
      return null;
    }

    try {
      const url = new URL(referrer);
      
      // Find matching search engine
      for (const engine of this.searchEngines) {
        if (engine.pattern.test(url.hostname)) {
          // Try each possible query parameter
          for (const param of engine.params) {
            const query = url.searchParams.get(param);
            if (query) {
              return {
                engine: engine.name,
                query: decodeURIComponent(query),
                referrer: referrer
              };
            }
          }
        }
      }
    } catch (err) {
      console.error('[IntentInference] Failed to parse referrer:', err);
    }

    return null;
  }

  /**
   * Classify activity type based on behavioral signals
   * Requirement 4.4: Define classification rules, analyze behavioral signals, assign confidence scores
   */
  classifyActivityType(activity, engagement) {
    // Calculate behavioral signals
    const signals = this.calculateSignals(activity, engagement);
    
    // Score each activity type
    const scores = {};
    for (const [type, rules] of Object.entries(this.activityTypes)) {
      scores[type] = this.scoreActivityType(type, rules, signals, activity);
    }

    // Find highest scoring type
    let bestType = 'browsing';
    let bestScore = 0;
    
    for (const [type, score] of Object.entries(scores)) {
      if (score > bestScore) {
        bestScore = score;
        bestType = type;
      }
    }

    // Calculate confidence (0-1)
    const confidence = Math.min(bestScore / 10, 1.0);

    return {
      type: bestType,
      confidence: parseFloat(confidence.toFixed(2)),
      scores,
      signals
    };
  }

  /**
   * Calculate behavioral signals from activity
   */
  calculateSignals(activity, engagement) {
    const timeOnPage = engagement.timeOnPage || 0;
    const scrollDepth = engagement.scrollDepth || 0;
    const interactionCount = engagement.interactionCount || 0;
    const mediaConsumption = engagement.mediaConsumption || {};

    return {
      fromSearch: this.extractSearchQuery(activity.referrer) !== null,
      quickBounce: timeOnPage < 10000, // < 10 seconds
      mediumEngagement: timeOnPage >= 10000 && timeOnPage < 60000, // 10s - 1min
      deepEngagement: timeOnPage >= 60000 && scrollDepth > 70, // > 1min and >70% scroll
      lowScroll: scrollDepth < 30,
      mediumScroll: scrollDepth >= 30 && scrollDepth < 70,
      highScroll: scrollDepth >= 70,
      lowInteraction: interactionCount < 3,
      mediumInteraction: interactionCount >= 3 && interactionCount < 10,
      interactionHeavy: interactionCount >= 10,
      mediaFocused: mediaConsumption.totalDuration > 30000, // > 30 seconds
      multipleVisits: false // Would need history tracking
    };
  }

  /**
   * Score an activity type based on signals and keywords
   */
  scoreActivityType(type, rules, signals, activity) {
    let score = 0;

    // Score based on signals (3 points per matching signal)
    for (const signal of rules.signals) {
      if (signals[signal]) {
        score += 3;
      }
    }

    // Score based on keywords in content (1 point per keyword)
    if (rules.keywords.length > 0) {
      const content = (activity.content?.text || '').toLowerCase();
      const title = (activity.title || '').toLowerCase();
      
      for (const keyword of rules.keywords) {
        if (content.includes(keyword) || title.includes(keyword)) {
          score += 1;
        }
      }
    }

    return score;
  }

  /**
   * Identify information needs from focus areas
   * Requirement 4.3: Analyze focus area content, identify likely user questions or goals
   */
  identifyInformationNeeds(activity, focusAreas) {
    const needs = [];

    // Extract from search query if available
    const searchQuery = this.extractSearchQuery(activity.referrer);
    if (searchQuery) {
      needs.push({
        type: 'search',
        need: `Looking for: ${searchQuery.query}`,
        confidence: 0.9,
        source: 'search_query'
      });
    }

    // Analyze focus area content for question patterns
    for (const area of focusAreas.slice(0, 3)) { // Top 3 focus areas
      const content = area.content || '';
      
      // Look for question patterns
      const questions = this.extractQuestions(content);
      for (const question of questions) {
        needs.push({
          type: 'question',
          need: question,
          confidence: 0.7,
          source: 'focus_area'
        });
      }

      // Look for how-to patterns
      const howTos = this.extractHowTos(content);
      for (const howTo of howTos) {
        needs.push({
          type: 'how_to',
          need: howTo,
          confidence: 0.8,
          source: 'focus_area'
        });
      }
    }

    // Limit to top 5 needs
    return needs.slice(0, 5);
  }

  /**
   * Extract questions from content
   */
  extractQuestions(content) {
    const questions = [];
    const sentences = content.split(/[.!?]+/);
    
    for (const sentence of sentences) {
      const trimmed = sentence.trim();
      // Look for question words
      if (/^(what|how|why|when|where|who|which|can|should|is|are|do|does)/i.test(trimmed)) {
        questions.push(trimmed.substring(0, 100));
      }
    }

    return questions.slice(0, 3);
  }

  /**
   * Extract how-to patterns from content
   */
  extractHowTos(content) {
    const howTos = [];
    const sentences = content.split(/[.!?]+/);
    
    for (const sentence of sentences) {
      const trimmed = sentence.trim();
      if (/how to|guide to|steps to|ways to/i.test(trimmed)) {
        howTos.push(trimmed.substring(0, 100));
      }
    }

    return howTos.slice(0, 2);
  }

  /**
   * Generate complete intent analysis
   */
  analyze(activity, engagement, focusAreas = []) {
    const searchQuery = this.extractSearchQuery(activity.referrer);
    const activityType = this.classifyActivityType(activity, engagement);
    const informationNeeds = this.identifyInformationNeeds(activity, focusAreas);

    return {
      searchQuery,
      activityType,
      informationNeeds,
      timestamp: Date.now()
    };
  }
}

// Export for use in background script
if (typeof self !== 'undefined' && self.constructor.name === 'ServiceWorkerGlobalScope') {
  self.IntentInferenceService = IntentInferenceService;
}
