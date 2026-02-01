// AI Service - Integration with browser AI APIs and Gemini

class AIService {
  constructor() {
    this.capabilities = {
      summarizer: false,
      translator: false,
      writer: false,
      rewriter: false,
      languageDetector: false,
      gemini: false
    };
    this.geminiApiKey = null;
    this.fallbackApiKey = null; // Removed exhausted fallback key
    this.preferredProvider = 'auto'; // auto, chrome, gemini
    this.rateLimitDelay = 1000; // 1 second between requests
    this.lastRequestTime = 0;
    this.requestQueue = [];
    this.isProcessingQueue = false;
    this.maxRetries = 3;
    this.rateLimitExceeded = false; // Track if we've hit rate limits
    this.checkCapabilities();
  }

  async checkCapabilities() {
    // Check for Chrome AI APIs - try multiple detection methods
    const globalScope = typeof window !== 'undefined' ? window : self;
    const hasAI = ('ai' in self) || (typeof globalScope !== 'undefined' && 'ai' in globalScope);
    
    console.log('[AIService] Checking for Chrome AI...', {
      'ai in self': 'ai' in self,
      'ai in globalScope': typeof globalScope !== 'undefined' && 'ai' in globalScope
    });

    if (hasAI) {
      const ai = self.ai || globalScope.ai;
      console.log('[AIService] Chrome AI detected, checking capabilities...');
      
      // Check Summarizer
      if ('summarizer' in ai) {
        try {
          const caps = await ai.summarizer.capabilities();
          this.capabilities.summarizer = caps && caps.available !== 'no';
          console.log('[AIService] Summarizer available:', this.capabilities.summarizer, caps);
        } catch (e) {
          console.warn('[AIService] Summarizer check failed:', e);
          this.capabilities.summarizer = false;
        }
      }

      // Check Translator
      if ('translator' in ai) {
        try {
          // Check with a common language pair
          const caps = await ai.translator.capabilities({
            sourceLanguage: 'en',
            targetLanguage: 'es'
          });
          this.capabilities.translator = caps !== 'no';
          console.log('[AIService] Translator available:', this.capabilities.translator, caps);
        } catch (e) {
          console.warn('[AIService] Translator check failed:', e);
          this.capabilities.translator = false;
        }
      }

      // Check Rewriter
      if ('rewriter' in ai) {
        try {
          const caps = await ai.rewriter.capabilities();
          this.capabilities.rewriter = caps && caps.available !== 'no';
          console.log('[AIService] Rewriter available:', this.capabilities.rewriter, caps);
        } catch (e) {
          console.warn('[AIService] Rewriter check failed:', e);
          this.capabilities.rewriter = false;
        }
      }

      // Check Writer
      if ('writer' in ai) {
        try {
          const caps = await ai.writer.capabilities();
          this.capabilities.writer = caps && caps.available !== 'no';
          console.log('[AIService] Writer available:', this.capabilities.writer, caps);
        } catch (e) {
          console.warn('[AIService] Writer check failed:', e);
          this.capabilities.writer = false;
        }
      }

      // Check Language Detector
      if ('languageDetector' in ai) {
        try {
          const caps = await ai.languageDetector.capabilities();
          this.capabilities.languageDetector = caps && caps.available !== 'no';
          console.log('[AIService] Language Detector available:', this.capabilities.languageDetector, caps);
        } catch (e) {
          console.warn('[AIService] Language Detector check failed:', e);
          this.capabilities.languageDetector = false;
        }
      }

      // Store reference to AI object
      this.ai = ai;
    } else {
      console.warn('[AIService] Chrome AI not available. Enable at chrome://flags');
    }

    // Check for Gemini API key
    try {
      const result = await chrome.storage.local.get(['geminiApiKey']);
      this.geminiApiKey = result.geminiApiKey || this.fallbackApiKey;
      this.capabilities.gemini = !!this.geminiApiKey;
      console.log('[AIService] Gemini API available:', this.capabilities.gemini);
    } catch (err) {
      console.warn('Could not load Gemini API key:', err);
      this.geminiApiKey = this.fallbackApiKey;
      this.capabilities.gemini = false;
    }

    console.log('[AIService] Final capabilities:', this.capabilities);
  }

  // Summarize text
  async summarize(text, options = {}) {
    try {
      // If provider is set to chrome only
      if (this.preferredProvider === 'chrome') {
        return await this.chromeSummarize(text, options);
      }

      // If provider is set to gemini only
      if (this.preferredProvider === 'gemini') {
        return await this.geminiSummarize(text);
      }

      // Auto mode: Try Chrome AI first
      const globalScope = typeof window !== 'undefined' ? window : self;
      if (this.capabilities.summarizer && globalScope.ai?.summarizer) {
        try {
          return await this.chromeSummarize(text, options);
        } catch (chromeErr) {
          console.warn('Chrome AI summarizer failed, trying Gemini:', chromeErr);
        }
      }
      
      // Fallback to Gemini
      if (this.capabilities.gemini && this.geminiApiKey) {
        try {
          return await this.geminiSummarize(text);
        } catch (geminiErr) {
          console.warn('Gemini API failed:', geminiErr);
          
          // If rate limit exceeded, try Chrome AI as fallback
          if (geminiErr.code === 'RATE_LIMIT_EXCEEDED') {
            console.log('[AIService] Rate limit exceeded, attempting Chrome AI fallback');
            if (this.capabilities.summarizer && globalScope.ai?.summarizer) {
              try {
                return await this.chromeSummarize(text, options);
              } catch (chromeFallbackErr) {
                console.warn('[AIService] Chrome AI fallback also failed:', chromeFallbackErr);
              }
            }
            
            // Provide helpful error message
            throw new Error(
              'Gemini API rate limit exceeded.\n\n' +
              'To continue:\n' +
              '1. Wait a few moments and try again, OR\n' +
              '2. Enable Chrome AI at chrome://flags/#optimization-guide-on-device-model, OR\n' +
              '3. Use a different AI provider in Settings'
            );
          }
        }
      }
      
      // Last resort: simple extraction
      console.log('Using fallback summarization');
      return this.fallbackSummarize(text);
    } catch (err) {
      console.error('Summarize error:', err);
      throw err;
    }
  }

  async chromeSummarize(text, options = {}) {
    const globalScope = typeof window !== 'undefined' ? window : self;
    const ai = this.ai || self.ai || globalScope.ai;
    if (!ai || !('summarizer' in ai)) {
      throw new Error('Summarizer API not available');
    }

    const availability = await ai.summarizer.capabilities();
    if (availability.available === 'no') {
      throw new Error('Summarizer not available');
    }

    const summarizer = await ai.summarizer.create({
      type: options.type || 'tl;dr',
      format: options.format || 'plain-text',
      length: options.length || 'medium',
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          console.log(`[Summarizer] Downloaded ${e.loaded * 100}%`);
        });
      }
    });
    
    const result = await summarizer.summarize(text);
    summarizer.destroy();
    return result;
  }

  // Translate text
  async translate(text, targetLang, sourceLang = 'en') {
    try {
      // If provider is set to chrome only
      if (this.preferredProvider === 'chrome') {
        return await this.chromeTranslate(text, targetLang, sourceLang);
      }

      // If provider is set to gemini only
      if (this.preferredProvider === 'gemini') {
        return await this.geminiTranslate(text, targetLang);
      }

      // Auto mode: Try Chrome AI first
      const globalScope = typeof window !== 'undefined' ? window : self;
      const ai = this.ai || self.ai || globalScope.ai;
      if (ai && 'translator' in ai) {
        try {
          return await this.chromeTranslate(text, targetLang, sourceLang);
        } catch (chromeErr) {
          console.warn('Chrome AI translator failed, trying Gemini:', chromeErr);
        }
      }
      
      // Fallback to Gemini
      if (this.capabilities.gemini && this.geminiApiKey) {
        try {
          return await this.geminiTranslate(text, targetLang);
        } catch (geminiErr) {
          console.warn('Gemini API failed:', geminiErr);
          
          // If rate limit exceeded, try Chrome AI as fallback
          if (geminiErr.code === 'RATE_LIMIT_EXCEEDED') {
            console.log('[AIService] Rate limit exceeded, attempting Chrome AI fallback');
            if (ai && 'translator' in ai) {
              try {
                return await this.chromeTranslate(text, targetLang, sourceLang);
              } catch (chromeFallbackErr) {
                console.warn('[AIService] Chrome AI fallback also failed:', chromeFallbackErr);
              }
            }
            
            // Provide helpful error message
            throw new Error(
              'Gemini API rate limit exceeded.\n\n' +
              'To continue:\n' +
              '1. Wait a few moments and try again, OR\n' +
              '2. Enable Chrome AI at chrome://flags/#optimization-guide-on-device-model, OR\n' +
              '3. Use a different AI provider in Settings'
            );
          }
        }
      }
      
      // Show helpful error with instructions
      const errorMsg = 'Translation not available.\n\n' +
        'To enable:\n' +
        '1. Add Gemini API key in Settings, OR\n' +
        '2. Enable Chrome AI at chrome://flags';
      throw new Error(errorMsg);
    } catch (err) {
      console.error('Translate error:', err);
      throw err;
    }
  }

  async chromeTranslate(text, targetLang, sourceLang = 'en') {
    const globalScope = typeof window !== 'undefined' ? window : self;
    const ai = this.ai || self.ai || globalScope.ai;
    if (!ai || !('translator' in ai)) {
      throw new Error('Translator API not available');
    }

    const availability = await ai.translator.capabilities({
      sourceLanguage: sourceLang,
      targetLanguage: targetLang
    });

    if (availability === 'no') {
      throw new Error('Translation not available for this language pair');
    }

    const translator = await ai.translator.create({
      sourceLanguage: sourceLang,
      targetLanguage: targetLang,
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          console.log(`[Translator] Downloaded ${e.loaded * 100}%`);
        });
      }
    });
    
    const result = await translator.translate(text);
    translator.destroy();
    return result;
  }

  // Rewrite text
  async rewrite(text, options = {}) {
    try {
      // If provider is set to chrome only
      if (this.preferredProvider === 'chrome') {
        return await this.chromeRewrite(text, options);
      }

      // If provider is set to gemini only
      if (this.preferredProvider === 'gemini') {
        return await this.geminiRewrite(text, options.tone || 'neutral');
      }

      // Auto mode: Try Chrome AI first
      const globalScope = typeof window !== 'undefined' ? window : self;
      const ai = this.ai || self.ai || globalScope.ai;
      if (ai && 'rewriter' in ai) {
        try {
          return await this.chromeRewrite(text, options);
        } catch (chromeErr) {
          console.warn('Chrome AI rewriter failed, trying Gemini:', chromeErr);
        }
      }
      
      // Fallback to Gemini
      if (this.capabilities.gemini && this.geminiApiKey) {
        try {
          return await this.geminiRewrite(text, options.tone || 'neutral');
        } catch (geminiErr) {
          console.warn('Gemini API failed:', geminiErr);
          
          // If rate limit exceeded, try Chrome AI as fallback
          if (geminiErr.code === 'RATE_LIMIT_EXCEEDED') {
            console.log('[AIService] Rate limit exceeded, attempting Chrome AI fallback');
            if (ai && 'rewriter' in ai) {
              try {
                return await this.chromeRewrite(text, options);
              } catch (chromeFallbackErr) {
                console.warn('[AIService] Chrome AI fallback also failed:', chromeFallbackErr);
              }
            }
            
            // Provide helpful error message
            throw new Error(
              'Gemini API rate limit exceeded.\n\n' +
              'To continue:\n' +
              '1. Wait a few moments and try again, OR\n' +
              '2. Enable Chrome AI at chrome://flags/#optimization-guide-on-device-model, OR\n' +
              '3. Use a different AI provider in Settings'
            );
          }
        }
      }
      
      // Show helpful error with instructions
      const errorMsg = 'Rewriter not available.\n\n' +
        'To enable:\n' +
        '1. Add Gemini API key in Settings, OR\n' +
        '2. Enable Chrome AI at chrome://flags';
      throw new Error(errorMsg);
    } catch (err) {
      console.error('Rewrite error:', err);
      throw err;
    }
  }

  async chromeRewrite(text, options = {}) {
    const globalScope = typeof window !== 'undefined' ? window : self;
    const ai = this.ai || self.ai || globalScope.ai;
    if (!ai || !('rewriter' in ai)) {
      throw new Error('Rewriter API not available');
    }

    const availability = await ai.rewriter.capabilities();
    if (availability.available === 'no') {
      throw new Error('Rewriter not available');
    }

    const rewriter = await ai.rewriter.create({
      tone: options.tone || 'as-is',
      format: options.format || 'as-is',
      length: options.length || 'as-is',
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          console.log(`[Rewriter] Downloaded ${e.loaded * 100}%`);
        });
      }
    });
    
    const result = await rewriter.rewrite(text);
    rewriter.destroy();
    return result;
  }

  // Write content
  async write(prompt, options = {}) {
    try {
      const globalScope = typeof window !== 'undefined' ? window : self;
      if (this.capabilities.writer && globalScope.ai?.writer) {
        const writer = await globalScope.ai.writer.create({
          tone: options.tone || 'neutral',
          format: options.format || 'plain-text',
          length: options.length || 'medium'
        });
        
        const result = await writer.write(prompt);
        writer.destroy();
        return result;
      }
      
      throw new Error('Writer API not available');
    } catch (err) {
      console.error('Write error:', err);
      throw new Error('Writing failed');
    }
  }

  // Detect language
  async detectLanguage(text) {
    try {
      const globalScope = typeof window !== 'undefined' ? window : self;
      if (this.capabilities.languageDetector && globalScope.ai?.languageDetector) {
        const detector = await globalScope.ai.languageDetector.create();
        const results = await detector.detect(text);
        detector.destroy();
        return results[0]?.detectedLanguage || 'unknown';
      }
      
      return 'unknown';
    } catch (err) {
      console.error('Language detection error:', err);
      return 'unknown';
    }
  }

  // Process request queue with FIFO ordering
  async processQueue() {
    if (this.isProcessingQueue || this.requestQueue.length === 0) {
      return;
    }
    
    this.isProcessingQueue = true;
    console.log(`[AIService] Processing queue with ${this.requestQueue.length} requests`);
    
    while (this.requestQueue.length > 0) {
      const request = this.requestQueue.shift();
      
      // Rate limiting - ensure minimum delay between requests
      const now = Date.now();
      const timeSinceLastRequest = now - this.lastRequestTime;
      if (timeSinceLastRequest < this.rateLimitDelay) {
        const waitTime = this.rateLimitDelay - timeSinceLastRequest;
        console.log(`[AIService] Rate limiting: waiting ${waitTime}ms`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
      
      try {
        this.lastRequestTime = Date.now();
        const response = await fetch(request.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request.body)
        });
        
        if (response.status === 429) {
          // Rate limited - exponential backoff
          const backoffTime = Math.min(1000 * Math.pow(2, this.maxRetries - request.retries), 10000);
          console.warn(`[AIService] Rate limited (429), waiting ${backoffTime}ms before retry`);
          await new Promise(resolve => setTimeout(resolve, backoffTime));
          
          if (request.retries > 0) {
            // Re-queue with decremented retries
            console.log(`[AIService] Re-queuing request, ${request.retries - 1} retries remaining`);
            this.requestQueue.unshift({
              ...request,
              retries: request.retries - 1
            });
            continue;
          } else {
            // Max retries exceeded
            this.rateLimitExceeded = true;
            const error = new Error('Rate limit exceeded. Try Chrome AI or wait a moment.');
            error.code = 'RATE_LIMIT_EXCEEDED';
            request.reject(error);
            continue;
          }
        }
        
        if (!response.ok) {
          let errorText;
          try {
            errorText = await response.json();
          } catch {
            errorText = await response.text();
          }
          console.error('[AIService] Gemini API error:', response.status, errorText);
          request.reject(new Error(`Gemini API request failed: ${response.status}`));
          continue;
        }
        
        const data = await response.json();
        request.resolve(data);
      } catch (err) {
        console.error('[AIService] Request processing error:', err);
        request.reject(err);
      }
    }
    
    this.isProcessingQueue = false;
    console.log('[AIService] Queue processing complete');
  }

  // Rate-limited Gemini API request with queue
  async makeGeminiRequest(url, body, retries = 3) {
    return new Promise((resolve, reject) => {
      this.requestQueue.push({ 
        url, 
        body, 
        retries, 
        resolve, 
        reject 
      });
      console.log(`[AIService] Request queued, queue length: ${this.requestQueue.length}`);
      this.processQueue();
    });
  }

  // Gemini API integration
  async geminiSummarize(text) {
    if (!this.geminiApiKey) {
      throw new Error('Gemini API key not configured. Please add your API key in Settings.');
    }
    
    const data = await this.makeGeminiRequest(
      `https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=${this.geminiApiKey}`,
      {
        contents: [{
          parts: [{
            text: `Summarize the following text in 2-3 sentences:\n\n${text}`
          }]
        }]
      }
    );

    return data.candidates[0]?.content?.parts[0]?.text || 'Summary not available';
  }

  async geminiTranslate(text, targetLang) {
    if (!this.geminiApiKey) {
      throw new Error('Gemini API key not configured. Please add your API key in Settings.');
    }
    
    const data = await this.makeGeminiRequest(
      `https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=${this.geminiApiKey}`,
      {
        contents: [{
          parts: [{
            text: `Translate the following text to ${targetLang}:\n\n${text}`
          }]
        }]
      }
    );

    return data.candidates[0]?.content?.parts[0]?.text || 'Translation not available';
  }

  async geminiRewrite(text, tone = 'neutral') {
    if (!this.geminiApiKey) {
      throw new Error('Gemini API key not configured. Please add your API key in Settings.');
    }
    
    const data = await this.makeGeminiRequest(
      `https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=${this.geminiApiKey}`,
      {
        contents: [{
          parts: [{
            text: `Rewrite the following text in a ${tone} tone:\n\n${text}`
          }]
        }]
      }
    );

    return data.candidates[0]?.content?.parts[0]?.text || 'Rewrite not available';
  }

  /**
   * Generate text from a prompt using Gemini AI
   * Used for custom prompts like activity summarization
   * Requirement 1.2: Send prompt to AI service, handle rate limiting and retries
   */
  async generateText(prompt) {
    if (!this.geminiApiKey) {
      throw new Error('Gemini API key not configured. Please add your API key in Settings.');
    }
    
    const data = await this.makeGeminiRequest(
      `https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=${this.geminiApiKey}`,
      {
        contents: [{
          parts: [{
            text: prompt
          }]
        }]
      }
    );

    const text = data.candidates[0]?.content?.parts[0]?.text;
    if (!text) {
      throw new Error('No text generated from AI');
    }

    return text;
  }

  // Fallback summarize (simple extraction)
  fallbackSummarize(text) {
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
    const maxSentences = 3;
    const summary = sentences.slice(0, maxSentences).join('. ') + '.';
    return summary;
  }

  // Get capabilities
  getCapabilities() {
    return { ...this.capabilities };
  }

  // Check if feature is available
  isAvailable(feature) {
    return this.capabilities[feature] || false;
  }

  // Set Gemini API key
  async setGeminiApiKey(apiKey) {
    this.geminiApiKey = apiKey;
    await chrome.storage.local.set({ geminiApiKey: apiKey });
    this.capabilities.gemini = !!apiKey;
  }
}

// Export for both browser and service worker contexts
if (typeof window !== 'undefined') {
  window.AIService = new AIService();
} else if (typeof self !== 'undefined') {
  self.AIService = new AIService();
}
