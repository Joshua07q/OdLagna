/**
 * Topic Extraction Service
 * 
 * Extracts and ranks topics from page content and user behavior.
 * Supports both explicit (headings, meta tags) and implicit (AI-powered) topic extraction.
 * 
 * Requirements: 3.1, 3.2, 3.3, 3.4
 */

class TopicExtractionService {
  constructor(aiService = null) {
    this.aiService = aiService;
  }

  /**
   * Extract topics from activity
   * Requirement 3.1, 3.3: Extract explicit and implicit topics
   */
  async extractTopics(activity, engagement) {
    // Extract explicit topics from structured content
    // Requirement 3.3: Extract topics from headings, meta keywords, page title
    const explicitTopics = this.extractExplicitTopics(activity.content);
    
    // Extract implicit topics using AI (if available)
    let implicitTopics = [];
    if (this.aiService && engagement.focusAreas && engagement.focusAreas.length > 0) {
      try {
        implicitTopics = await this.extractImplicitTopics(
          activity.content,
          engagement.focusAreas
        );
      } catch (err) {
        console.error('[TopicExtraction] Failed to extract implicit topics:', err);
      }
    }
    
    // Combine and rank topics
    // Requirement 3.2, 3.4: Rank topics by relevance based on user attention
    const allTopics = [...explicitTopics, ...implicitTopics];
    const rankedTopics = this.rankTopics(allTopics, engagement);
    
    return rankedTopics;
  }

  /**
   * Extract explicit topics from structured content
   * Requirement 3.3: Extract from headings (h1-h6), meta keywords, page title
   */
  extractExplicitTopics(content) {
    const topics = [];
    
    if (!content) {
      return topics;
    }

    // Extract from page title
    if (content.title) {
      const titleWords = this.extractKeywords(content.title);
      titleWords.forEach(word => {
        topics.push({
          text: word,
          type: 'explicit',
          source: 'title',
          weight: 1.2 // Title is important
        });
      });
    }

    // Extract from headings
    if (content.headings && Array.isArray(content.headings)) {
      content.headings.forEach(heading => {
        const keywords = this.extractKeywords(heading.text);
        keywords.forEach(word => {
          topics.push({
            text: word,
            type: 'explicit',
            source: 'heading',
            weight: 1.0,
            level: heading.level
          });
        });
      });
    }

    // Extract from meta keywords
    if (content.metadata?.keywords) {
      const keywords = Array.isArray(content.metadata.keywords) 
        ? content.metadata.keywords 
        : content.metadata.keywords.split(',');
      
      keywords.forEach(keyword => {
        topics.push({
          text: keyword.trim(),
          type: 'explicit',
          source: 'meta',
          weight: 0.8
        });
      });
    }

    // Extract from meta description
    if (content.metadata?.description) {
      const keywords = this.extractKeywords(content.metadata.description);
      keywords.forEach(word => {
        topics.push({
          text: word,
          type: 'explicit',
          source: 'meta_description',
          weight: 0.7
        });
      });
    }

    return topics;
  }

  /**
   * Extract keywords from text
   */
  extractKeywords(text) {
    if (!text) return [];

    // Remove common stop words
    const stopWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
      'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'been',
      'be', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
      'should', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those'
    ]);

    // Extract words (2+ characters, alphanumeric)
    const words = text.toLowerCase()
      .match(/\b[a-z0-9]{2,}\b/g) || [];

    // Filter stop words and deduplicate
    const keywords = [...new Set(words.filter(word => !stopWords.has(word)))];

    return keywords.slice(0, 10); // Limit to 10 keywords per source
  }

  /**
   * Extract implicit topics using AI analysis
   * Requirement 3.1: AI-powered topic extraction
   */
  async extractImplicitTopics(content, focusAreas) {
    if (!this.aiService) {
      return [];
    }

    // Build content from focus areas
    const focusContent = focusAreas
      .slice(0, 3) // Top 3 focus areas
      .map(area => area.content)
      .join('\n\n')
      .substring(0, 5000); // Limit to 5000 chars

    if (!focusContent) {
      return [];
    }

    const prompt = `Analyze this content and extract 5-10 main topics or themes.
Focus on what the content is actually about, not just keywords.

Content:
${focusContent}

Return topics as a JSON array of strings, e.g. ["topic1", "topic2", "topic3"]`;

    try {
      const response = await this.aiService.generateText(prompt);
      const topics = JSON.parse(response);
      
      return topics.map(t => ({
        text: t,
        type: 'implicit',
        source: 'ai',
        weight: 0.9
      }));
    } catch (err) {
      console.error('[TopicExtraction] AI extraction failed:', err);
      return [];
    }
  }

  /**
   * Rank topics by relevance based on engagement
   * Requirement 3.2, 3.4: Weight topics by source, boost topics from focus areas
   */
  rankTopics(topics, engagement) {
    // Count topic occurrences and calculate scores
    const topicMap = new Map();

    topics.forEach(topic => {
      const key = topic.text.toLowerCase();
      
      if (!topicMap.has(key)) {
        topicMap.set(key, {
          text: topic.text,
          types: new Set([topic.type]),
          sources: new Set([topic.source]),
          weight: 0,
          count: 0
        });
      }

      const existing = topicMap.get(key);
      existing.types.add(topic.type);
      existing.sources.add(topic.source);
      existing.weight += topic.weight;
      existing.count += 1;
    });

    // Calculate relevance scores
    const rankedTopics = Array.from(topicMap.values()).map(topic => {
      let relevance = topic.weight;

      // Boost topics from focus areas
      // Requirement 3.4: Boost topics from focus areas
      if (engagement.focusAreas && engagement.focusAreas.length > 0) {
        const inFocusArea = engagement.focusAreas.some(area => 
          area.content && area.content.toLowerCase().includes(topic.text.toLowerCase())
        );
        if (inFocusArea) {
          relevance *= 1.5;
        }
      }

      // Boost topics from headings
      if (topic.sources.has('heading')) {
        relevance *= 1.3;
      }

      // Boost topics that appear multiple times
      relevance *= (1 + Math.log(topic.count));

      return {
        text: topic.text,
        relevance: parseFloat(relevance.toFixed(2)),
        types: Array.from(topic.types),
        sources: Array.from(topic.sources),
        count: topic.count
      };
    });

    // Sort by relevance and return top 10
    return rankedTopics
      .sort((a, b) => b.relevance - a.relevance)
      .slice(0, 10);
  }

  /**
   * Generate complete topic analysis
   */
  async analyze(activity, engagement) {
    const topics = await this.extractTopics(activity, engagement);

    return {
      topics,
      topicCount: topics.length,
      timestamp: Date.now()
    };
  }
}

// Export for use in background script
if (typeof self !== 'undefined' && self.constructor.name === 'ServiceWorkerGlobalScope') {
  self.TopicExtractionService = TopicExtractionService;
}
