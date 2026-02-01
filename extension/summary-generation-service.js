/**
 * Summary Generation Service
 * 
 * Generates natural language summaries of user browsing activity using AI.
 * Integrates data from all analysis services to create contextual summaries.
 * 
 * Requirements: 1.2, 1.3, 1.5
 */

class SummaryGenerationService {
  constructor(aiService) {
    this.aiService = aiService;
    this.model = 'gemini-1.5-flash'; // Model identifier
  }

  /**
   * Generate contextual summary
   * Requirement 1.2: Generate AI-powered summaries
   */
  async generateSummary(activity, analysis) {
    const { engagement, intent, topics } = analysis;
    
    // Build AI prompt
    const prompt = this.buildSummaryPrompt(activity, engagement, intent, topics);
    
    try {
      // Generate summary using AI
      const summaryText = await this.aiService.generateText(prompt);
      
      // Post-process summary
      const processedSummary = this.postProcessSummary(summaryText, activity, analysis);
      
      return {
        text: processedSummary,
        metadata: {
          generatedAt: Date.now(),
          model: this.model,
          topics: topics.topics?.slice(0, 5).map(t => t.text) || [],
          intent: intent.activityType?.type || 'unknown',
          confidence: intent.activityType?.confidence || 0
        }
      };
    } catch (err) {
      console.error('[SummaryGeneration] Failed to generate summary:', err);
      
      // Fallback to template-based summary
      return this.generateFallbackSummary(activity, analysis);
    }
  }

  /**
   * Build AI prompt for summary generation
   * Requirement 1.2, 1.5: Include engagement metrics, topics, media, focus areas
   */
  buildSummaryPrompt(activity, engagement, intent, topics) {
    const url = activity.url;
    const title = activity.title || 'Unknown Page';
    const timeSpent = Math.round((engagement.timeOnPage || 0) / 1000);
    const scrollDepth = Math.round(engagement.scrollDepth || 0);
    const interactionCount = engagement.interactionCount || 0;
    const activityType = intent.activityType?.type || 'browsing';
    
    // Build media list
    const consumedMedia = activity.media?.filter(m => m.consumed) || [];
    const mediaList = consumedMedia.length > 0
      ? `\n\nMedia consumed:\n${consumedMedia.map(m => `- ${m.title} (${m.type})`).join('\n')}`
      : '';
    
    // Build topic list
    const topicList = topics.topics?.slice(0, 5).map(t => t.text).join(', ') || 'none identified';
    
    // Build focus areas
    const focusAreas = engagement.focusAreas?.slice(0, 3) || [];
    const focusAreaText = focusAreas.length > 0
      ? `\n\nKey sections viewed:\n${focusAreas.map(area => `- ${area.content?.substring(0, 100) || 'Section'}...`).join('\n')}`
      : '';
    
    // Build search context
    const searchContext = intent.searchQuery
      ? `\n\nSearch query: "${intent.searchQuery.query}" (from ${intent.searchQuery.engine})`
      : '';

    return `Generate a detailed, contextual summary of what the user did on this webpage.
Focus on their actual activities, not just describing the page.
Use past tense and action-oriented language (watched, read, searched for, etc.).

URL: ${url}
Page Title: ${title}
Time Spent: ${timeSpent} seconds
Scroll Depth: ${scrollDepth}%
Interactions: ${interactionCount}
Activity Type: ${activityType}
Main Topics: ${topicList}${searchContext}${mediaList}${focusAreaText}

Write a 2-3 sentence summary that answers: "What did I do on this site?"
Include specific details like article titles, video names, or topics explored.
Be concise but informative.`;
  }

  /**
   * Post-process AI-generated summary
   * Requirement 1.3, 1.5: Ensure specific details, verify action-oriented language, add metadata
   */
  postProcessSummary(summaryText, activity, analysis) {
    let processed = summaryText.trim();

    // Remove quotes if AI wrapped the response
    if (processed.startsWith('"') && processed.endsWith('"')) {
      processed = processed.slice(1, -1);
    }

    // Ensure it's not too long (max 500 chars)
    if (processed.length > 500) {
      processed = processed.substring(0, 497) + '...';
    }

    // Requirement 1.5: Verify it contains action words (action-oriented language)
    const actionWords = [
      'watched', 'read', 'viewed', 'searched', 'explored', 'listened', 
      'browsed', 'looked', 'checked', 'reviewed', 'studied', 'examined',
      'compared', 'learned', 'discovered', 'found', 'clicked', 'played'
    ];
    const hasAction = actionWords.some(word => processed.toLowerCase().includes(word));
    
    if (!hasAction) {
      // Prepend with activity type to ensure action-oriented language
      const activityType = analysis.intent.activityType?.type || 'browsed';
      processed = `User ${activityType} this page. ${processed}`;
    }

    // Requirement 1.3: Verify specific details are included
    // Check if summary contains specific identifiable content
    const hasSpecificDetails = this.verifySpecificDetails(processed, activity, analysis);
    
    if (!hasSpecificDetails) {
      // Add specific details if missing
      processed = this.addSpecificDetails(processed, activity, analysis);
    }

    return processed;
  }

  /**
   * Verify if summary contains specific details
   * Requirement 1.3: Check for article titles, video names, product descriptions, search queries
   */
  verifySpecificDetails(summaryText, activity, analysis) {
    const lowerSummary = summaryText.toLowerCase();
    
    // Check if it contains media titles
    const consumedMedia = activity.media?.filter(m => m.consumed) || [];
    if (consumedMedia.length > 0) {
      const hasMediaTitle = consumedMedia.some(m => 
        lowerSummary.includes(m.title.toLowerCase().substring(0, 20))
      );
      if (hasMediaTitle) return true;
    }

    // Check if it contains search query
    if (analysis.intent.searchQuery?.query) {
      const queryWords = analysis.intent.searchQuery.query.toLowerCase().split(' ');
      const hasQueryWords = queryWords.some(word => 
        word.length > 3 && lowerSummary.includes(word)
      );
      if (hasQueryWords) return true;
    }

    // Check if it contains topics
    const topics = analysis.topics.topics || [];
    if (topics.length > 0) {
      const hasTopics = topics.slice(0, 3).some(t => 
        lowerSummary.includes(t.text.toLowerCase())
      );
      if (hasTopics) return true;
    }

    // Check if it contains page title
    if (activity.title) {
      const titleWords = activity.title.toLowerCase().split(' ');
      const significantWords = titleWords.filter(w => w.length > 4);
      const hasTitleWords = significantWords.some(word => 
        lowerSummary.includes(word)
      );
      if (hasTitleWords) return true;
    }

    return false;
  }

  /**
   * Add specific details to summary if missing
   * Requirement 1.3: Include article titles, video names, topics
   */
  addSpecificDetails(summaryText, activity, analysis) {
    let enhanced = summaryText;

    // Add media titles if consumed
    const consumedMedia = activity.media?.filter(m => m.consumed) || [];
    if (consumedMedia.length > 0 && consumedMedia.length <= 3) {
      const mediaList = consumedMedia.map(m => `"${m.title}"`).join(', ');
      enhanced += ` Media: ${mediaList}.`;
    }

    // Add search query if available
    if (analysis.intent.searchQuery?.query) {
      enhanced += ` Searched for: "${analysis.intent.searchQuery.query}".`;
    }

    // Add top topics if available
    const topics = analysis.topics.topics || [];
    if (topics.length > 0) {
      const topicList = topics.slice(0, 3).map(t => t.text).join(', ');
      enhanced += ` Topics: ${topicList}.`;
    }

    return enhanced;
  }

  /**
   * Generate fallback summary when AI is unavailable
   */
  generateFallbackSummary(activity, analysis) {
    const { engagement, intent, topics } = analysis;
    
    const title = activity.title || 'this page';
    const timeSpent = Math.round((engagement.timeOnPage || 0) / 1000);
    const activityType = intent.activityType?.type || 'browsed';
    
    // Build media mention
    const consumedMedia = activity.media?.filter(m => m.consumed) || [];
    const mediaText = consumedMedia.length > 0
      ? ` Watched/listened to ${consumedMedia.length} media item(s).`
      : '';
    
    // Build topic mention
    const topTopics = topics.topics?.slice(0, 3).map(t => t.text).join(', ') || '';
    const topicText = topTopics ? ` Topics: ${topTopics}.` : '';
    
    const summaryText = `User ${activityType} "${title}" for ${timeSpent} seconds.${mediaText}${topicText}`;

    return {
      text: summaryText,
      metadata: {
        generatedAt: Date.now(),
        model: 'fallback',
        topics: topics.topics?.slice(0, 5).map(t => t.text) || [],
        intent: activityType,
        confidence: 0.5
      }
    };
  }

  /**
   * Generate complete activity summary with all analysis
   */
  async analyze(activity, behavioralAnalysis, intentAnalysis, topicAnalysis) {
    const analysis = {
      engagement: behavioralAnalysis.engagement,
      intent: intentAnalysis,
      topics: topicAnalysis
    };

    const summary = await this.generateSummary(activity, analysis);

    return {
      summary,
      analysis,
      timestamp: Date.now()
    };
  }
}

// Export for use in background script
if (typeof self !== 'undefined' && self.constructor.name === 'ServiceWorkerGlobalScope') {
  self.SummaryGenerationService = SummaryGenerationService;
}
