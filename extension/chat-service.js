// Chat Service - Conversational AI for browsing history

class ChatService {
  constructor() {
    this.db = null;
    this.vectorSearch = null;
    this.embeddingService = null;
    this.aiService = null;
    this.conversationHistory = [];
    this.maxHistoryLength = 10; // Keep last 10 messages for context
  }

  /**
   * Initialize service dependencies
   */
  async init() {
    // Initialize database
    this.db = window.DatabaseManager;
    if (!this.db) {
      throw new Error('DatabaseManager not available');
    }
    await this.db.init();

    // Initialize vector search
    this.vectorSearch = window.VectorSearchService;
    if (!this.vectorSearch) {
      throw new Error('VectorSearchService not available');
    }

    // Ensure index is built
    if (!this.vectorSearch.isIndexBuilt) {
      await this.vectorSearch.buildIndex();
    }

    // Initialize embedding service
    this.embeddingService = window.EmbeddingService;
    if (!this.embeddingService) {
      throw new Error('EmbeddingService not available');
    }

    // Initialize AI service
    this.aiService = window.AIService;
    if (!this.aiService) {
      throw new Error('AIService not available');
    }

    // Load conversation history
    await this.loadHistory();

    console.log('[ChatService] Initialized successfully');
  }

  /**
   * Send a message and get AI response
   * @param {string} message - User message
   * @returns {Promise<ChatResponse>}
   */
  async sendMessage(message) {
    if (!message || message.trim().length === 0) {
      throw new Error('Message cannot be empty');
    }

    const startTime = Date.now();
    console.log('[ChatService] Processing message:', message);

    try {
      // Add user message to history
      const userMessage = {
        id: this.generateId(),
        role: 'user',
        content: message,
        timestamp: Date.now()
      };
      this.conversationHistory.push(userMessage);
      await this.db.saveChatMessage(userMessage);

      // Get relevant seeds as context
      const relevantSeeds = await this.getRelevantSeeds(message, 20);
      console.log(`[ChatService] Found ${relevantSeeds.length} relevant seeds`);

      // Build context prompt
      const contextPrompt = this.buildContextPrompt(message, relevantSeeds);

      // Generate AI response
      const aiResponse = await this.generateResponse(contextPrompt, message);

      // Extract citations from response
      const citations = this.extractCitations(aiResponse, relevantSeeds);

      // Generate suggested follow-up queries
      const suggestedQueries = this.generateSuggestedQueries(message, relevantSeeds);

      // Create assistant message
      const assistantMessage = {
        id: this.generateId(),
        role: 'assistant',
        content: aiResponse,
        timestamp: Date.now(),
        citations: citations.map(c => ({
          seedId: c.seed.id,
          title: c.seed.title,
          url: c.seed.url,
          relevance: c.score
        })),
        relevantSeeds: relevantSeeds.map(r => r.seed.id)
      };

      this.conversationHistory.push(assistantMessage);
      await this.db.saveChatMessage(assistantMessage);

      // Trim history if too long
      if (this.conversationHistory.length > this.maxHistoryLength * 2) {
        this.conversationHistory = this.conversationHistory.slice(-this.maxHistoryLength * 2);
      }

      const duration = Date.now() - startTime;
      console.log(`[ChatService] Response generated in ${duration}ms`);

      return {
        message: aiResponse,
        citations,
        suggestedQueries,
        relevantSeeds
      };
    } catch (err) {
      console.error('[ChatService] Error processing message:', err);
      throw err;
    }
  }

  /**
   * Get relevant seeds for query using vector search
   * @param {string} query
   * @param {number} limit
   * @returns {Promise<SearchResult[]>}
   */
  async getRelevantSeeds(query, limit = 20) {
    try {
      // Parse time-based queries
      const timeRange = this.vectorSearch.parseTimeQuery(query);

      // Perform hybrid search for better results
      const results = await this.vectorSearch.hybridSearch(query, {
        limit,
        threshold: 0.5, // Lower threshold for chat context
        timeRange,
        keywordWeight: 0.4,
        vectorWeight: 0.6
      });

      return results;
    } catch (err) {
      console.error('[ChatService] Error retrieving relevant seeds:', err);
      // Fallback to keyword search
      return [];
    }
  }

  /**
   * Build context prompt with seed summaries
   * @param {string} query
   * @param {SearchResult[]} seeds
   * @returns {string}
   */
  buildContextPrompt(query, seeds) {
    let prompt = `You are a helpful assistant that helps users find information from their browsing history. `;
    prompt += `Answer the user's question based on the following browsing history entries.\n\n`;

    if (seeds.length === 0) {
      prompt += `No relevant browsing history found for this query.\n\n`;
    } else {
      prompt += `Relevant browsing history (${seeds.length} entries):\n\n`;

      seeds.forEach((result, index) => {
        const seed = result.seed;
        prompt += `[${index + 1}] ${seed.title}\n`;
        prompt += `URL: ${seed.url}\n`;
        prompt += `Date: ${new Date(seed.timestamp).toLocaleString()}\n`;

        if (seed.content?.summary) {
          prompt += `Summary: ${seed.content.summary}\n`;
        } else if (seed.content?.text) {
          // Use first 200 chars of content
          const text = seed.content.text.substring(0, 200);
          prompt += `Content: ${text}...\n`;
        }

        if (seed.content?.contentType) {
          prompt += `Type: ${seed.content.contentType}\n`;
        }

        prompt += `\n`;
      });
    }

    // Add conversation history for context
    if (this.conversationHistory.length > 0) {
      prompt += `\nPrevious conversation:\n`;
      const recentHistory = this.conversationHistory.slice(-6); // Last 3 exchanges
      recentHistory.forEach(msg => {
        prompt += `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}\n`;
      });
      prompt += `\n`;
    }

    prompt += `User question: ${query}\n\n`;
    prompt += `Please provide a helpful answer based on the browsing history above. `;
    prompt += `If you reference specific entries, mention them by number (e.g., "According to entry [1]..."). `;
    prompt += `If no relevant information is found, politely let the user know.`;

    return prompt;
  }

  /**
   * Generate AI response
   * @param {string} contextPrompt
   * @param {string} userQuery
   * @returns {Promise<string>}
   */
  async generateResponse(contextPrompt, userQuery) {
    try {
      // Use Gemini API for chat (better for conversational responses)
      if (this.aiService.capabilities.gemini && this.aiService.geminiApiKey) {
        return await this.generateGeminiResponse(contextPrompt);
      }

      // Fallback to Chrome AI summarizer
      if (this.aiService.capabilities.summarizer) {
        return await this.aiService.summarize(contextPrompt, {
          type: 'tl;dr',
          length: 'medium'
        });
      }

      throw new Error('No AI service available for chat');
    } catch (err) {
      console.error('[ChatService] Error generating response:', err);
      throw new Error('Failed to generate response: ' + err.message);
    }
  }

  /**
   * Generate response using Gemini API
   * @param {string} prompt
   * @returns {Promise<string>}
   */
  async generateGeminiResponse(prompt) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${this.aiService.geminiApiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: prompt }]
          }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 500
          }
        })
      }
    );

    if (!response.ok) {
      throw new Error(`Gemini API error: ${response.status}`);
    }

    const data = await response.json();
    return data.candidates[0]?.content?.parts[0]?.text || 'I apologize, but I could not generate a response.';
  }

  /**
   * Extract citations from AI response
   * @param {string} response
   * @param {SearchResult[]} seeds
   * @returns {SeedCitation[]}
   */
  extractCitations(response, seeds) {
    const citations = [];
    const citationPattern = /\[(\d+)\]/g;
    const matches = [...response.matchAll(citationPattern)];

    const citedIndices = new Set(matches.map(m => parseInt(m[1]) - 1));

    // Add cited seeds
    citedIndices.forEach(index => {
      if (index >= 0 && index < seeds.length) {
        const result = seeds[index];
        citations.push({
          seed: result.seed,
          relevance: result.score
        });
      }
    });

    // If no citations found, add top 3 most relevant
    if (citations.length === 0 && seeds.length > 0) {
      seeds.slice(0, 3).forEach(result => {
        citations.push({
          seed: result.seed,
          relevance: result.score
        });
      });
    }

    return citations;
  }

  /**
   * Generate suggested follow-up queries
   * @param {string} query
   * @param {SearchResult[]} seeds
   * @returns {string[]}
   */
  generateSuggestedQueries(query, seeds) {
    const suggestions = [];

    // Time-based suggestions
    if (!query.toLowerCase().includes('today')) {
      suggestions.push('What did I browse today?');
    }
    if (!query.toLowerCase().includes('yesterday')) {
      suggestions.push('Show me yesterday\'s pages');
    }

    // Content-type suggestions
    const hasVideos = seeds.some(r => r.seed.content?.contentType === 'video');
    const hasArticles = seeds.some(r => r.seed.content?.contentType === 'article');

    if (hasVideos && !query.toLowerCase().includes('video')) {
      suggestions.push('Find related videos');
    }
    if (hasArticles && !query.toLowerCase().includes('article')) {
      suggestions.push('Show similar articles');
    }

    // Domain-based suggestions
    const domains = [...new Set(seeds.map(r => r.seed.metadata?.domain).filter(Boolean))];
    if (domains.length > 0 && !query.toLowerCase().includes(domains[0])) {
      suggestions.push(`More from ${domains[0]}`);
    }

    return suggestions.slice(0, 3);
  }

  /**
   * Load conversation history from database
   * @returns {Promise<void>}
   */
  async loadHistory() {
    try {
      const messages = await this.db.getChatHistory(this.maxHistoryLength * 2);
      this.conversationHistory = messages;
      console.log(`[ChatService] Loaded ${messages.length} messages from history`);
    } catch (err) {
      console.error('[ChatService] Error loading history:', err);
      this.conversationHistory = [];
    }
  }

  /**
   * Get chat history
   * @returns {ChatMessage[]}
   */
  getChatHistory() {
    return [...this.conversationHistory];
  }

  /**
   * Clear conversation history
   * @returns {Promise<void>}
   */
  async clearHistory() {
    this.conversationHistory = [];
    await this.db.clearChatHistory();
    console.log('[ChatService] History cleared');
  }

  /**
   * Generate unique ID
   * @returns {string}
   */
  generateId() {
    return `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.ChatService = new ChatService();
} else if (typeof self !== 'undefined') {
  self.ChatService = new ChatService();
}

console.log('[ChatService] Module loaded');
