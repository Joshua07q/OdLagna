/**
 * Activity Capture Service
 * 
 * Captures comprehensive user activity data from web pages including:
 * - Scroll tracking and viewport analysis
 * - Media detection and playback monitoring
 * - User interactions (clicks, focus, input)
 * - Content extraction and reading patterns
 * 
 * Requirements: 1.1, 1.4, 5.1, 5.4
 */

class ActivityCaptureService {
  constructor() {
    this.currentActivity = null;
    this.eventBuffer = [];
    this.mediaTrackers = new Map();
    this.bufferSize = 50; // Max events to buffer before batch processing
    this.flushInterval = 5000; // Flush buffer every 5 seconds
    this.flushTimer = null;
  }

  /**
   * Start tracking activity for a tab
   * Requirement 1.1: Capture comprehensive activity data
   */
  async startTracking(tabId, url, title = '') {
    console.log('[ActivityCapture] Starting tracking for tab:', tabId, url);
    
    // Finalize any existing activity
    if (this.currentActivity && this.currentActivity.tabId === tabId) {
      await this.finalizeActivity();
    }

    this.currentActivity = {
      id: `activity_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      tabId,
      url,
      title,
      startTime: Date.now(),
      endTime: null,
      duration: 0,
      
      // Content data
      content: {
        title: title,
        text: '',
        headings: [],
        metadata: {}
      },
      
      // Behavioral data
      scrollData: {
        maxDepth: 0,
        sections: []
      },
      
      interactions: [],
      media: [],
      
      // Analysis results (populated later)
      engagement: null,
      topics: null,
      intent: null,
      summary: null
    };

    // Start buffer flush timer
    this.startBufferFlush();

    return this.currentActivity.id;
  }

  /**
   * Record scroll event
   * Requirement 1.4: Track which sections were viewed and for how long
   */
  recordScroll(scrollDepth, visibleContent, timestamp = Date.now()) {
    if (!this.currentActivity) {
      console.warn('[ActivityCapture] No active activity to record scroll');
      return;
    }

    // Update max scroll depth
    this.currentActivity.scrollData.maxDepth = Math.max(
      this.currentActivity.scrollData.maxDepth,
      scrollDepth
    );

    // Record section view
    const section = {
      depth: scrollDepth,
      content: visibleContent,
      timestamp: timestamp
    };

    this.currentActivity.scrollData.sections.push(section);

    // Add to event buffer
    this.bufferEvent({
      type: 'scroll',
      data: { scrollDepth, visibleContent },
      timestamp
    });
  }

  /**
   * Record media playback
   * Requirement 1.1: Capture media consumption
   * Requirement 2.5: Distinguish played vs present media
   */
  recordMediaPlayback(mediaType, title, duration, metadata = {}) {
    if (!this.currentActivity) {
      console.warn('[ActivityCapture] No active activity to record media');
      return;
    }

    const mediaId = `media_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const event = metadata.event || 'detected';
    
    // Determine if media was actually played
    // Requirement 2.5: Mark media as "consumed" only if played
    const wasPlayed = metadata.userInitiated === true || 
                     event === 'play' || 
                     event === 'ended' || 
                     event === 'progress';
    
    // Filter out autoplay and background media
    // Requirement 2.5: Filter out autoplay and background media
    const isAutoplay = metadata.autoplay === true || 
                      (event === 'play' && metadata.userInitiated === false);
    
    const mediaRecord = {
      id: mediaId,
      type: mediaType, // 'video', 'audio', 'podcast'
      title,
      duration,
      playedAt: Date.now(),
      metadata,
      event,
      wasPlayed, // Track if media was actually played
      isAutoplay, // Track if media was autoplayed
      consumed: wasPlayed && !isAutoplay // Only mark as consumed if played by user
    };

    // Check if this media already exists (update instead of duplicate)
    const existingMedia = this.currentActivity.media.find(m => 
      m.title === title && m.type === mediaType
    );

    if (existingMedia) {
      // Update existing media record
      existingMedia.duration = Math.max(existingMedia.duration, duration);
      existingMedia.metadata = { ...existingMedia.metadata, ...metadata };
      existingMedia.event = event;
      existingMedia.wasPlayed = existingMedia.wasPlayed || wasPlayed;
      existingMedia.consumed = existingMedia.consumed || (wasPlayed && !isAutoplay);
      
      this.mediaTrackers.set(existingMedia.id, existingMedia);
    } else {
      // Add new media record
      this.currentActivity.media.push(mediaRecord);
      this.mediaTrackers.set(mediaId, mediaRecord);
    }

    // Add to event buffer
    this.bufferEvent({
      type: 'media_playback',
      data: mediaRecord,
      timestamp: Date.now()
    });

    console.log('[ActivityCapture] Recorded media playback:', mediaType, title, 'consumed:', mediaRecord.consumed);
  }

  /**
   * Get consumed media (only media that was actually played)
   * Requirement 2.5: Distinguish between media that was played versus merely present
   */
  getConsumedMedia() {
    if (!this.currentActivity) {
      return [];
    }

    return this.currentActivity.media.filter(m => m.consumed === true);
  }

  /**
   * Get all detected media (including non-played)
   */
  getAllMedia() {
    if (!this.currentActivity) {
      return [];
    }

    return this.currentActivity.media;
  }

  /**
   * Calculate interaction count metrics
   * Requirement 5.5: Calculate interaction count metrics
   */
  calculateInteractionMetrics() {
    if (!this.currentActivity) {
      return null;
    }

    const interactions = this.currentActivity.interactions;
    
    // Count by type
    const byType = {};
    interactions.forEach(interaction => {
      byType[interaction.type] = (byType[interaction.type] || 0) + 1;
    });

    // Count by target
    const byTarget = {};
    interactions.forEach(interaction => {
      byTarget[interaction.target] = (byTarget[interaction.target] || 0) + 1;
    });

    // Calculate interaction rate (interactions per minute)
    const duration = this.currentActivity.duration || 
                    (Date.now() - this.currentActivity.startTime);
    const interactionRate = (interactions.length / (duration / 60000)).toFixed(2);

    return {
      total: interactions.length,
      byType,
      byTarget,
      interactionRate: parseFloat(interactionRate),
      uniqueTargets: Object.keys(byTarget).length
    };
  }

  /**
   * Identify high-interaction areas
   * Requirement 5.5: Identify high-interaction areas
   */
  identifyHighInteractionAreas(threshold = 3) {
    if (!this.currentActivity) {
      return [];
    }

    const interactions = this.currentActivity.interactions;
    
    // Group by section/context
    const areaInteractions = {};
    
    interactions.forEach(interaction => {
      // Use section from context, or target as fallback
      const area = interaction.data?.context?.section || 
                  interaction.data?.context?.nearestHeading ||
                  interaction.target;
      
      if (!areaInteractions[area]) {
        areaInteractions[area] = {
          area,
          count: 0,
          interactions: [],
          types: new Set()
        };
      }
      
      areaInteractions[area].count++;
      areaInteractions[area].interactions.push(interaction);
      areaInteractions[area].types.add(interaction.type);
    });

    // Filter areas above threshold and sort by count
    const highInteractionAreas = Object.values(areaInteractions)
      .filter(area => area.count >= threshold)
      .map(area => ({
        ...area,
        types: Array.from(area.types)
      }))
      .sort((a, b) => b.count - a.count);

    return highInteractionAreas;
  }

  /**
   * Get interaction summary
   */
  getInteractionSummary() {
    const metrics = this.calculateInteractionMetrics();
    const highAreas = this.identifyHighInteractionAreas();

    return {
      metrics,
      highInteractionAreas: highAreas,
      hasSignificantInteraction: metrics && metrics.total > 5
    };
  }

  /**
   * Record user interaction
   * Requirement 5.4: Record clicks, focus, and input events
   */
  recordInteraction(type, target, data = {}) {
    if (!this.currentActivity) {
      console.warn('[ActivityCapture] No active activity to record interaction');
      return;
    }

    const interaction = {
      type, // 'click', 'focus', 'input'
      target,
      data,
      timestamp: Date.now()
    };

    this.currentActivity.interactions.push(interaction);

    // Add to event buffer
    this.bufferEvent({
      type: 'interaction',
      data: interaction,
      timestamp: Date.now()
    });
  }

  /**
   * Update content data
   * Requirement 1.1: Capture content viewed
   */
  updateContent(content) {
    if (!this.currentActivity) {
      console.warn('[ActivityCapture] No active activity to update content');
      return;
    }

    this.currentActivity.content = {
      ...this.currentActivity.content,
      ...content
    };
  }

  /**
   * Buffer event for batch processing
   */
  bufferEvent(event) {
    this.eventBuffer.push(event);

    // Flush if buffer is full
    if (this.eventBuffer.length >= this.bufferSize) {
      this.flushBuffer();
    }
  }

  /**
   * Start periodic buffer flush
   */
  startBufferFlush() {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }

    this.flushTimer = setInterval(() => {
      this.flushBuffer();
    }, this.flushInterval);
  }

  /**
   * Flush event buffer
   */
  flushBuffer() {
    if (this.eventBuffer.length === 0) {
      return;
    }

    console.log('[ActivityCapture] Flushing event buffer:', this.eventBuffer.length, 'events');
    
    // Process buffered events (could send to background for processing)
    // For now, just clear the buffer
    this.eventBuffer = [];
  }

  /**
   * Stop buffer flush timer
   */
  stopBufferFlush() {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
  }

  /**
   * Finalize and return activity data
   * Requirement 1.1: Complete activity data capture
   */
  async finalizeActivity() {
    if (!this.currentActivity) {
      console.warn('[ActivityCapture] No active activity to finalize');
      return null;
    }

    // Stop buffer flush
    this.stopBufferFlush();

    // Flush any remaining events
    this.flushBuffer();

    // Calculate final duration
    const endTime = Date.now();
    const activity = {
      ...this.currentActivity,
      endTime,
      duration: endTime - this.currentActivity.startTime
    };

    console.log('[ActivityCapture] Finalized activity:', activity.id, 'Duration:', activity.duration, 'ms');

    // Clear current activity
    this.currentActivity = null;
    this.mediaTrackers.clear();

    return activity;
  }

  /**
   * Get current activity
   */
  getCurrentActivity() {
    return this.currentActivity;
  }

  /**
   * Check if tracking is active
   */
  isTracking() {
    return this.currentActivity !== null;
  }

  /**
   * Validate activity data
   * Ensures all required fields are present
   */
  validateActivity(activity) {
    const required = ['id', 'tabId', 'url', 'startTime', 'content', 'scrollData', 'interactions', 'media'];
    
    for (const field of required) {
      if (!(field in activity)) {
        console.error('[ActivityCapture] Missing required field:', field);
        return false;
      }
    }

    return true;
  }
}

// Export for use in background script
if (typeof self !== 'undefined' && self.constructor.name === 'ServiceWorkerGlobalScope') {
  self.ActivityCaptureService = ActivityCaptureService;
}
