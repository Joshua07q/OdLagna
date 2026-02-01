// Activity Filter Service - Filtering system for activity search

/**
 * Activity Filter Service
 * Provides filtering capabilities for activity search results
 */
class ActivityFilterService {
  constructor() {
    this.db = null;
    console.log('[ActivityFilter] Service initialized');
  }

  /**
   * Initialize database connection
   */
  async init() {
    const globalScope = typeof window !== 'undefined' ? window : self;
    
    if (!this.db) {
      this.db = globalScope.DatabaseManager || new DatabaseManager();
      await this.db.init();
    }
    
    console.log('[ActivityFilter] Database initialized');
  }

  /**
   * Create activity type filter
   * @param {ActivityRecord[]} activities - Activities to filter
   * @param {string|string[]} activityTypes - Activity type(s) to filter by
   * @returns {ActivityRecord[]} - Filtered activities
   */
  filterByActivityType(activities, activityTypes) {
    if (!activityTypes || (Array.isArray(activityTypes) && activityTypes.length === 0)) {
      return activities;
    }

    const types = Array.isArray(activityTypes) ? activityTypes : [activityTypes];
    const normalizedTypes = types.map(t => t.toLowerCase());

    return activities.filter(activity => {
      const activityType = activity.intent?.type?.toLowerCase() || 'unknown';
      return normalizedTypes.includes(activityType);
    });
  }

  /**
   * Create date range filter
   * @param {ActivityRecord[]} activities - Activities to filter
   * @param {Object} dateRange - Date range object with start and end timestamps
   * @param {number} dateRange.start - Start timestamp (ms)
   * @param {number} dateRange.end - End timestamp (ms)
   * @returns {ActivityRecord[]} - Filtered activities
   */
  filterByDateRange(activities, dateRange) {
    if (!dateRange || (!dateRange.start && !dateRange.end)) {
      return activities;
    }

    const start = dateRange.start || 0;
    const end = dateRange.end || Date.now();

    return activities.filter(activity => {
      const timestamp = activity.startTime || activity.timestamp || 0;
      return timestamp >= start && timestamp <= end;
    });
  }

  /**
   * Create topic filter
   * @param {ActivityRecord[]} activities - Activities to filter
   * @param {string|string[]} topics - Topic(s) to filter by
   * @returns {ActivityRecord[]} - Filtered activities
   */
  filterByTopic(activities, topics) {
    if (!topics || (Array.isArray(topics) && topics.length === 0)) {
      return activities;
    }

    const topicList = Array.isArray(topics) ? topics : [topics];
    const normalizedTopics = topicList.map(t => t.toLowerCase().trim());

    return activities.filter(activity => {
      const activityTopics = (activity.topicStrings || []).map(t => t.toLowerCase());
      
      // Check if any of the filter topics match any of the activity topics
      return normalizedTopics.some(filterTopic => 
        activityTopics.some(activityTopic => 
          activityTopic.includes(filterTopic) || filterTopic.includes(activityTopic)
        )
      );
    });
  }

  /**
   * Create domain filter
   * @param {ActivityRecord[]} activities - Activities to filter
   * @param {string|string[]} domains - Domain(s) to filter by
   * @returns {ActivityRecord[]} - Filtered activities
   */
  filterByDomain(activities, domains) {
    if (!domains || (Array.isArray(domains) && domains.length === 0)) {
      return activities;
    }

    const domainList = Array.isArray(domains) ? domains : [domains];
    const normalizedDomains = domainList.map(d => d.toLowerCase());

    return activities.filter(activity => {
      const activityDomain = (activity.domain || '').toLowerCase();
      return normalizedDomains.includes(activityDomain);
    });
  }

  /**
   * Apply multiple filters to activities
   * @param {ActivityRecord[]} activities - Activities to filter
   * @param {Object} filters - Filter configuration
   * @param {string|string[]} filters.activityType - Activity type filter
   * @param {Object} filters.dateRange - Date range filter {start, end}
   * @param {string|string[]} filters.topics - Topic filter
   * @param {string|string[]} filters.domains - Domain filter
   * @returns {ActivityRecord[]} - Filtered activities
   */
  applyFilters(activities, filters = {}) {
    if (!activities || activities.length === 0) {
      return [];
    }

    let filtered = activities;

    // Apply activity type filter
    if (filters.activityType) {
      filtered = this.filterByActivityType(filtered, filters.activityType);
      console.log(`[ActivityFilter] After activity type filter: ${filtered.length} activities`);
    }

    // Apply date range filter
    if (filters.dateRange) {
      filtered = this.filterByDateRange(filtered, filters.dateRange);
      console.log(`[ActivityFilter] After date range filter: ${filtered.length} activities`);
    }

    // Apply topic filter
    if (filters.topics) {
      filtered = this.filterByTopic(filtered, filters.topics);
      console.log(`[ActivityFilter] After topic filter: ${filtered.length} activities`);
    }

    // Apply domain filter
    if (filters.domains) {
      filtered = this.filterByDomain(filtered, filters.domains);
      console.log(`[ActivityFilter] After domain filter: ${filtered.length} activities`);
    }

    console.log(`[ActivityFilter] Applied filters: ${activities.length} -> ${filtered.length} activities`);
    
    return filtered;
  }

  /**
   * Get available filter values from activities
   * @param {ActivityRecord[]} activities - Activities to analyze
   * @returns {Object} - Available filter values
   */
  getAvailableFilters(activities) {
    const activityTypes = new Set();
    const topics = new Set();
    const domains = new Set();
    let minDate = Infinity;
    let maxDate = -Infinity;

    activities.forEach(activity => {
      // Collect activity types
      const type = activity.intent?.type || 'unknown';
      activityTypes.add(type);

      // Collect topics
      (activity.topicStrings || []).forEach(topic => topics.add(topic));

      // Collect domains
      if (activity.domain) {
        domains.add(activity.domain);
      }

      // Track date range
      const timestamp = activity.startTime || activity.timestamp || 0;
      if (timestamp > 0) {
        minDate = Math.min(minDate, timestamp);
        maxDate = Math.max(maxDate, timestamp);
      }
    });

    return {
      activityTypes: Array.from(activityTypes).sort(),
      topics: Array.from(topics).sort(),
      domains: Array.from(domains).sort(),
      dateRange: {
        min: minDate === Infinity ? null : minDate,
        max: maxDate === -Infinity ? null : maxDate
      }
    };
  }

  /**
   * Create preset date range filters
   * @returns {Object} - Preset date ranges
   */
  getPresetDateRanges() {
    const now = Date.now();
    const oneDay = 24 * 60 * 60 * 1000;

    return {
      today: {
        start: now - oneDay,
        end: now,
        label: 'Today'
      },
      lastWeek: {
        start: now - (7 * oneDay),
        end: now,
        label: 'Last 7 days'
      },
      lastMonth: {
        start: now - (30 * oneDay),
        end: now,
        label: 'Last 30 days'
      },
      lastThreeMonths: {
        start: now - (90 * oneDay),
        end: now,
        label: 'Last 3 months'
      },
      lastYear: {
        start: now - (365 * oneDay),
        end: now,
        label: 'Last year'
      }
    };
  }

  /**
   * Validate filter configuration
   * @param {Object} filters - Filter configuration
   * @returns {Object} - Validation result {valid: boolean, errors: string[]}
   */
  validateFilters(filters) {
    const errors = [];

    // Validate activity type
    if (filters.activityType) {
      const validTypes = ['browsing', 'researching', 'shopping', 'learning', 'entertainment', 'unknown'];
      const types = Array.isArray(filters.activityType) ? filters.activityType : [filters.activityType];
      
      types.forEach(type => {
        if (!validTypes.includes(type.toLowerCase())) {
          errors.push(`Invalid activity type: ${type}`);
        }
      });
    }

    // Validate date range
    if (filters.dateRange) {
      if (filters.dateRange.start && filters.dateRange.end) {
        if (filters.dateRange.start > filters.dateRange.end) {
          errors.push('Date range start must be before end');
        }
      }
      
      if (filters.dateRange.start && filters.dateRange.start > Date.now()) {
        errors.push('Date range start cannot be in the future');
      }
    }

    // Validate topics
    if (filters.topics) {
      const topics = Array.isArray(filters.topics) ? filters.topics : [filters.topics];
      
      topics.forEach(topic => {
        if (typeof topic !== 'string' || topic.trim().length === 0) {
          errors.push('Topics must be non-empty strings');
        }
      });
    }

    // Validate domains
    if (filters.domains) {
      const domains = Array.isArray(filters.domains) ? filters.domains : [filters.domains];
      
      domains.forEach(domain => {
        if (typeof domain !== 'string' || domain.trim().length === 0) {
          errors.push('Domains must be non-empty strings');
        }
      });
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.ActivityFilterService = new ActivityFilterService();
} else if (typeof self !== 'undefined') {
  self.ActivityFilterService = new ActivityFilterService();
}

console.log('[ActivityFilter] Module loaded');
