/**
 * Behavioral Analysis Service
 * Analyzes raw activity data to extract behavioral patterns and engagement metrics
 */

class BehavioralAnalysisService {
  constructor() {
    this.DEEP_READ_THRESHOLD = 5000; // 5 seconds
    this.FOCUS_AREA_PERCENTILE = 0.7; // Top 30% by dwell time
  }

  /**
   * Analyze activity to extract engagement metrics
   * @param {Object} activity - Activity record with duration, scrollData, interactions, media
   * @returns {Object} Engagement metrics
   */
  analyzeEngagement(activity) {
    if (!activity) {
      throw new Error('Activity is required');
    }

    return {
      timeOnPage: activity.duration || 0,
      scrollDepth: activity.scrollData?.maxDepth || 0,
      interactionCount: activity.interactions?.length || 0,
      mediaConsumption: this.analyzeMediaConsumption(activity.media || []),
      readingPatterns: this.analyzeReadingPatterns(activity.scrollData || { sections: [] }),
      focusAreas: this.identifyFocusAreas(activity.scrollData?.sections || [])
    };
  }

  /**
   * Analyze media consumption patterns
   * @param {Array} mediaRecords - Array of media records
   * @returns {Object} Media consumption analysis
   */
  analyzeMediaConsumption(mediaRecords) {
    if (!Array.isArray(mediaRecords)) {
      mediaRecords = [];
    }

    const totalDuration = mediaRecords.reduce((sum, m) => sum + (m.duration || 0), 0);
    const byType = this.groupByType(mediaRecords);
    const completed = mediaRecords.filter(m => {
      const totalLength = m.metadata?.totalDuration || m.metadata?.length || 0;
      return totalLength > 0 && m.duration > totalLength * 0.8;
    });

    return {
      totalItems: mediaRecords.length,
      totalDuration,
      byType,
      completed: completed.length
    };
  }

  /**
   * Group media records by type
   * @param {Array} mediaRecords - Array of media records
   * @returns {Object} Media grouped by type
   */
  groupByType(mediaRecords) {
    const grouped = {};
    
    for (const media of mediaRecords) {
      const type = media.type || 'unknown';
      if (!grouped[type]) {
        grouped[type] = [];
      }
      grouped[type].push(media);
    }

    return grouped;
  }

  /**
   * Analyze reading patterns from scroll data
   * @param {Object} scrollData - Scroll data with sections
   * @returns {Object} Reading pattern analysis
   */
  analyzeReadingPatterns(scrollData) {
    const sections = scrollData.sections || [];
    
    if (sections.length === 0) {
      return {
        sectionsViewed: 0,
        averageDwellTime: 0,
        deepReadSections: []
      };
    }

    const dwellTimes = this.calculateDwellTimes(sections);
    const deepReadSections = sections.filter((s, i) => dwellTimes[i] > this.DEEP_READ_THRESHOLD);

    return {
      sectionsViewed: sections.length,
      averageDwellTime: dwellTimes.reduce((a, b) => a + b, 0) / dwellTimes.length,
      deepReadSections
    };
  }

  /**
   * Calculate dwell times for each section
   * @param {Array} sections - Array of section records with timestamps
   * @returns {Array} Dwell times in milliseconds
   */
  calculateDwellTimes(sections) {
    if (!sections || sections.length === 0) {
      return [];
    }

    const dwellTimes = [];
    
    for (let i = 0; i < sections.length; i++) {
      if (i < sections.length - 1) {
        // Time until next section
        dwellTimes.push(sections[i + 1].timestamp - sections[i].timestamp);
      } else {
        // Last section: use average of previous dwell times or default
        const avgDwell = dwellTimes.length > 0
          ? dwellTimes.reduce((a, b) => a + b, 0) / dwellTimes.length
          : 1000;
        dwellTimes.push(avgDwell);
      }
    }

    return dwellTimes;
  }

  /**
   * Identify areas where user spent significant time
   * @param {Array} sections - Array of section records
   * @returns {Array} Focus areas sorted by dwell time
   */
  identifyFocusAreas(sections) {
    if (!sections || sections.length === 0) {
      return [];
    }

    const dwellTimes = this.calculateDwellTimes(sections);
    const threshold = this.calculateDwellThreshold(dwellTimes);

    const focusAreas = sections
      .map((section, i) => ({
        ...section,
        dwellTime: dwellTimes[i]
      }))
      .filter(s => s.dwellTime > threshold)
      .sort((a, b) => b.dwellTime - a.dwellTime);

    return focusAreas;
  }

  /**
   * Calculate dwell time threshold for focus areas
   * @param {Array} dwellTimes - Array of dwell times
   * @returns {number} Threshold in milliseconds
   */
  calculateDwellThreshold(dwellTimes) {
    if (!dwellTimes || dwellTimes.length === 0) {
      return 0;
    }

    // Use percentile-based threshold
    const sorted = [...dwellTimes].sort((a, b) => a - b);
    const index = Math.floor(sorted.length * this.FOCUS_AREA_PERCENTILE);
    
    return sorted[index] || 0;
  }

  /**
   * Infer user intent from behavior
   * @param {Object} activity - Activity record
   * @param {Object} engagement - Engagement metrics
   * @returns {Object} Intent classification with confidence
   */
  inferIntent(activity, engagement) {
    const signals = {
      fromSearch: this.detectSearchReferrer(activity.referrer),
      quickBounce: engagement.timeOnPage < 10000,
      deepEngagement: engagement.scrollDepth > 70 && engagement.timeOnPage > 60000,
      mediaFocused: engagement.mediaConsumption.totalDuration > 30000,
      interactionHeavy: engagement.interactionCount > 10
    };

    // Classify activity type based on signals
    if (signals.mediaFocused) {
      return { type: 'entertainment', confidence: 0.8 };
    }
    
    if (signals.deepEngagement) {
      return { type: 'research', confidence: 0.9 };
    }
    
    if (signals.interactionHeavy) {
      return { type: 'shopping', confidence: 0.7 };
    }
    
    if (signals.quickBounce) {
      return { type: 'browsing', confidence: 0.6 };
    }

    return { type: 'reading', confidence: 0.5 };
  }

  /**
   * Detect if referrer is from a search engine
   * @param {string} referrer - Referrer URL
   * @returns {boolean} True if from search engine
   */
  detectSearchReferrer(referrer) {
    if (!referrer) {
      return false;
    }

    const searchEngines = [
      'google.com',
      'bing.com',
      'yahoo.com',
      'duckduckgo.com',
      'baidu.com',
      'yandex.com'
    ];

    return searchEngines.some(engine => referrer.includes(engine));
  }

  /**
   * Extract search query from referrer URL
   * @param {string} referrer - Referrer URL
   * @returns {string|null} Search query or null
   */
  extractSearchQuery(referrer) {
    if (!referrer) {
      return null;
    }

    try {
      const url = new URL(referrer);
      const params = ['q', 'query', 'search', 'p', 'text'];
      
      for (const param of params) {
        const value = url.searchParams.get(param);
        if (value) {
          return decodeURIComponent(value);
        }
      }
    } catch (e) {
      console.error('Failed to parse referrer URL:', e);
    }

    return null;
  }
}

// Export for use in extension
if (typeof module !== 'undefined' && module.exports) {
  module.exports = BehavioralAnalysisService;
}
