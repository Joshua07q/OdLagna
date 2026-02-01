/**
 * Automatic Summary Generation Service
 * 
 * Handles automatic generation of activity summaries:
 * - Tab close event listener
 * - Timeout-based generation after inactivity
 * - Background processing queue with retry logic
 * 
 * Requirements: 6.1, 6.2
 */

class AutomaticSummaryService {
  constructor() {
    // Tab tracking
    this.activeActivities = new Map(); // tabId -> { activityId, url, startTime, lastInteraction, timeoutId }
    
    // Configuration
    this.inactivityTimeout = 5 * 60 * 1000; // 5 minutes default
    this.minActivityDuration = 5000; // Minimum 5 seconds to generate summary
    
    // Processing queue
    this.processingQueue = [];
    this.isProcessing = false;
    this.maxRetries = 3;
    this.retryDelay = 5000; // 5 seconds
    
    // Services (will be injected)
    this.activityCaptureService = null;
    this.behavioralAnalysisService = null;
    this.intentInferenceService = null;
    this.topicExtractionService = null;
    this.summaryGenerationService = null;
    this.databaseManager = null;
    
    console.log('[AutomaticSummary] Service initialized');
  }

  /**
   * Initialize with required services
   */
  initialize(services) {
    this.activityCaptureService = services.activityCaptureService;
    this.behavioralAnalysisService = services.behavioralAnalysisService;
    this.intentInferenceService = services.intentInferenceService;
    this.topicExtractionService = services.topicExtractionService;
    this.summaryGenerationService = services.summaryGenerationService;
    this.databaseManager = services.databaseManager;
    
    console.log('[AutomaticSummary] Services injected');
  }

  /**
   * Set inactivity timeout
   * Requirement 6.1: Create configurable timeout (default 5 minutes)
   */
  setInactivityTimeout(timeoutMs) {
    this.inactivityTimeout = timeoutMs;
    console.log('[AutomaticSummary] Inactivity timeout set to:', timeoutMs, 'ms');
  }

  /**
   * Register activity for a tab
   * Requirement 6.1: Track activity and set up timeout
   */
  registerActivity(tabId, activityId, url) {
    console.log('[AutomaticSummary] Registering activity:', tabId, activityId);
    
    // Clear any existing timeout for this tab
    if (this.activeActivities.has(tabId)) {
      const existing = this.activeActivities.get(tabId);
      if (existing.timeoutId) {
        clearTimeout(existing.timeoutId);
      }
    }
    
    // Set up new timeout
    // Requirement 6.1: Trigger generation after inactivity
    const timeoutId = setTimeout(() => {
      console.log('[AutomaticSummary] Inactivity timeout reached for tab:', tabId);
      this.handleInactivityTimeout(tabId);
    }, this.inactivityTimeout);
    
    this.activeActivities.set(tabId, {
      activityId,
      url,
      startTime: Date.now(),
      lastInteraction: Date.now(),
      timeoutId
    });
  }

  /**
   * Update last interaction time for a tab
   * Requirement 6.1: Reset timer on user interaction
   */
  updateInteraction(tabId) {
    if (!this.activeActivities.has(tabId)) {
      return;
    }
    
    const activity = this.activeActivities.get(tabId);
    activity.lastInteraction = Date.now();
    
    // Reset timeout
    // Requirement 6.1: Reset timer on user interaction
    if (activity.timeoutId) {
      clearTimeout(activity.timeoutId);
    }
    
    activity.timeoutId = setTimeout(() => {
      console.log('[AutomaticSummary] Inactivity timeout reached for tab:', tabId);
      this.handleInactivityTimeout(tabId);
    }, this.inactivityTimeout);
    
    this.activeActivities.set(tabId, activity);
  }

  /**
   * Handle tab close event
   * Requirement 6.1: Listen for tab removal events, trigger summary generation on close
   */
  async handleTabClose(tabId) {
    console.log('[AutomaticSummary] Tab closed:', tabId);
    
    if (!this.activeActivities.has(tabId)) {
      console.log('[AutomaticSummary] No active activity for tab:', tabId);
      return;
    }
    
    const activity = this.activeActivities.get(tabId);
    
    // Clear timeout
    if (activity.timeoutId) {
      clearTimeout(activity.timeoutId);
    }
    
    // Check if activity duration meets minimum threshold
    const duration = Date.now() - activity.startTime;
    if (duration < this.minActivityDuration) {
      console.log('[AutomaticSummary] Activity too short, skipping summary:', duration, 'ms');
      this.activeActivities.delete(tabId);
      return;
    }
    
    // Queue summary generation
    // Requirement 6.1: Trigger summary generation on close
    await this.queueSummaryGeneration(tabId, activity.activityId, 'tab_close');
    
    // Remove from active activities
    this.activeActivities.delete(tabId);
  }

  /**
   * Handle inactivity timeout
   * Requirement 6.1: Trigger generation after inactivity
   */
  async handleInactivityTimeout(tabId) {
    console.log('[AutomaticSummary] Handling inactivity timeout for tab:', tabId);
    
    if (!this.activeActivities.has(tabId)) {
      return;
    }
    
    const activity = this.activeActivities.get(tabId);
    
    // Check if activity duration meets minimum threshold
    const duration = Date.now() - activity.startTime;
    if (duration < this.minActivityDuration) {
      console.log('[AutomaticSummary] Activity too short, skipping summary:', duration, 'ms');
      this.activeActivities.delete(tabId);
      return;
    }
    
    // Queue summary generation
    // Requirement 6.1: Trigger generation after inactivity
    await this.queueSummaryGeneration(tabId, activity.activityId, 'inactivity_timeout');
    
    // Remove from active activities
    this.activeActivities.delete(tabId);
  }

  /**
   * Handle browser shutdown
   * Requirement 6.1: Handle browser shutdown gracefully
   */
  async handleBrowserShutdown() {
    console.log('[AutomaticSummary] Browser shutting down, finalizing all activities');
    
    // Queue summary generation for all active activities
    const promises = [];
    for (const [tabId, activity] of this.activeActivities.entries()) {
      const duration = Date.now() - activity.startTime;
      if (duration >= this.minActivityDuration) {
        promises.push(this.queueSummaryGeneration(tabId, activity.activityId, 'browser_shutdown'));
      }
      
      // Clear timeout
      if (activity.timeoutId) {
        clearTimeout(activity.timeoutId);
      }
    }
    
    // Wait for all to be queued
    await Promise.all(promises);
    
    // Clear active activities
    this.activeActivities.clear();
    
    console.log('[AutomaticSummary] All activities finalized');
  }

  /**
   * Queue summary generation task
   * Requirement 6.2: Queue summary generation tasks, process asynchronously without blocking
   */
  async queueSummaryGeneration(tabId, activityId, trigger) {
    console.log('[AutomaticSummary] Queueing summary generation:', activityId, 'trigger:', trigger);
    
    const task = {
      id: `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      tabId,
      activityId,
      trigger,
      queuedAt: Date.now(),
      retries: 0,
      status: 'queued',
      error: null
    };
    
    this.processingQueue.push(task);
    
    // Start processing if not already running
    // Requirement 6.2: Process asynchronously without blocking
    if (!this.isProcessing) {
      this.processQueue();
    }
    
    return task.id;
  }

  /**
   * Process the summary generation queue
   * Requirement 6.2: Process asynchronously without blocking
   */
  async processQueue() {
    if (this.isProcessing) {
      return;
    }
    
    this.isProcessing = true;
    console.log('[AutomaticSummary] Starting queue processing');
    
    while (this.processingQueue.length > 0) {
      const task = this.processingQueue[0];
      
      try {
        console.log('[AutomaticSummary] Processing task:', task.id);
        task.status = 'processing';
        
        // Generate summary
        await this.generateSummary(task);
        
        // Mark as complete and remove from queue
        task.status = 'completed';
        task.completedAt = Date.now();
        this.processingQueue.shift();
        
        console.log('[AutomaticSummary] Task completed:', task.id);
      } catch (err) {
        console.error('[AutomaticSummary] Task failed:', task.id, err);
        
        task.error = err.message;
        task.retries++;
        
        // Retry logic
        // Requirement 6.2: Implement retry logic for failures
        if (task.retries < this.maxRetries) {
          console.log('[AutomaticSummary] Retrying task:', task.id, 'attempt:', task.retries + 1);
          task.status = 'retrying';
          
          // Move to end of queue and wait before retry
          this.processingQueue.shift();
          this.processingQueue.push(task);
          
          // Wait before next retry
          await new Promise(resolve => setTimeout(resolve, this.retryDelay));
        } else {
          // Max retries reached, mark as failed
          console.error('[AutomaticSummary] Task failed after max retries:', task.id);
          task.status = 'failed';
          task.failedAt = Date.now();
          
          // Remove from queue
          this.processingQueue.shift();
        }
      }
    }
    
    this.isProcessing = false;
    console.log('[AutomaticSummary] Queue processing complete');
  }

  /**
   * Generate summary for an activity
   */
  async generateSummary(task) {
    console.log('[AutomaticSummary] Generating summary for activity:', task.activityId);
    
    // Check if services are available
    if (!this.activityCaptureService || !this.summaryGenerationService) {
      throw new Error('Required services not initialized');
    }
    
    // Finalize activity if not already finalized
    let activity = this.activityCaptureService.getCurrentActivity();
    if (activity && activity.id === task.activityId) {
      activity = await this.activityCaptureService.finalizeActivity();
    }
    
    if (!activity) {
      throw new Error('Activity not found: ' + task.activityId);
    }
    
    // Validate activity
    if (!this.activityCaptureService.validateActivity(activity)) {
      throw new Error('Invalid activity data');
    }
    
    // Perform behavioral analysis
    if (!this.behavioralAnalysisService) {
      throw new Error('Behavioral analysis service not initialized');
    }
    const behavioralAnalysis = this.behavioralAnalysisService.analyze(activity);
    
    // Perform intent inference
    if (!this.intentInferenceService) {
      throw new Error('Intent inference service not initialized');
    }
    const intentAnalysis = this.intentInferenceService.analyze(
      activity,
      behavioralAnalysis.engagement,
      behavioralAnalysis.engagement.focusAreas
    );
    
    // Perform topic extraction
    if (!this.topicExtractionService) {
      throw new Error('Topic extraction service not initialized');
    }
    const topicAnalysis = await this.topicExtractionService.analyze(
      activity,
      behavioralAnalysis.engagement
    );
    
    // Generate summary
    const analysis = {
      engagement: behavioralAnalysis.engagement,
      intent: intentAnalysis,
      topics: topicAnalysis
    };
    
    const summary = await this.summaryGenerationService.generateSummary(activity, analysis);
    
    // Attach summary to activity
    activity.summary = summary;
    activity.engagement = behavioralAnalysis.engagement;
    activity.intent = intentAnalysis;
    activity.topics = topicAnalysis.topics;
    
    // Save to database
    if (this.databaseManager) {
      await this.databaseManager.saveActivity(activity);
      console.log('[AutomaticSummary] Activity saved to database:', activity.id);
    }
    
    console.log('[AutomaticSummary] Summary generated:', summary.text);
    
    return activity;
  }

  /**
   * Get queue status
   */
  getQueueStatus() {
    return {
      queueLength: this.processingQueue.length,
      isProcessing: this.isProcessing,
      activeActivities: this.activeActivities.size,
      tasks: this.processingQueue.map(task => ({
        id: task.id,
        activityId: task.activityId,
        status: task.status,
        retries: task.retries,
        queuedAt: task.queuedAt
      }))
    };
  }

  /**
   * Clear failed tasks from queue
   */
  clearFailedTasks() {
    const failedCount = this.processingQueue.filter(t => t.status === 'failed').length;
    this.processingQueue = this.processingQueue.filter(t => t.status !== 'failed');
    console.log('[AutomaticSummary] Cleared', failedCount, 'failed tasks');
    return failedCount;
  }

  /**
   * Retry failed tasks
   */
  retryFailedTasks() {
    const failedTasks = this.processingQueue.filter(t => t.status === 'failed');
    failedTasks.forEach(task => {
      task.status = 'queued';
      task.retries = 0;
      task.error = null;
    });
    
    console.log('[AutomaticSummary] Retrying', failedTasks.length, 'failed tasks');
    
    if (failedTasks.length > 0 && !this.isProcessing) {
      this.processQueue();
    }
    
    return failedTasks.length;
  }
}

// Export for use in background script
if (typeof self !== 'undefined' && self.constructor.name === 'ServiceWorkerGlobalScope') {
  self.AutomaticSummaryService = AutomaticSummaryService;
}
