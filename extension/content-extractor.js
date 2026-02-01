// Content Extractor Service for Od Lagna

class ContentExtractor {
  constructor(aiService = null) {
    this.maxTextLength = 50000; // Max characters to extract
    this.summaryLength = 200; // Target summary word count
    this.aiService = aiService;
  }

  /**
   * Extract content from current page
   * @param {number} tabId - Tab ID to extract from
   * @returns {Promise<ExtractedContent>}
   */
  async extractFromPage(tabId) {
    try {
      console.log('[ContentExtractor] Extracting content from tab:', tabId);

      // Inject extraction script into the page
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        func: this._extractPageData
      });

      if (!results || results.length === 0) {
        throw new Error('No extraction results');
      }

      const pageData = results[0].result;
      console.log('[ContentExtractor] Extracted page data:', {
        textLength: pageData.text?.length,
        metadataKeys: Object.keys(pageData.metadata || {}),
        mediaCount: pageData.media?.length
      });

      return pageData;
    } catch (err) {
      console.error('[ContentExtractor] Extraction failed:', err);
      throw err;
    }
  }

  /**
   * Function injected into page to extract data
   * This runs in the page context
   */
  _extractPageData() {
    const result = {
      text: '',
      metadata: {},
      media: [],
      rawHtml: ''
    };

    try {
      // Extract metadata from meta tags
      result.metadata = extractMetadata();

      // Extract main text content
      result.text = extractMainText();

      // Extract media URLs
      result.media = extractMedia();

      // Store raw HTML for advanced processing
      result.rawHtml = document.documentElement.outerHTML.substring(0, 100000);

      return result;
    } catch (err) {
      console.error('[ContentExtractor] Page extraction error:', err);
      return result;
    }

    // Helper: Extract metadata
    function extractMetadata() {
      const metadata = {
        title: document.title || '',
        description: '',
        author: '',
        publishDate: null,
        keywords: [],
        language: document.documentElement.lang || 'en',
        ogData: {},
        twitterData: {}
      };

      // Get meta tags
      const metaTags = document.querySelectorAll('meta');
      metaTags.forEach(tag => {
        const name = tag.getAttribute('name') || tag.getAttribute('property') || '';
        const content = tag.getAttribute('content') || '';

        if (!content) return;

        // Standard meta tags
        if (name === 'description') {
          metadata.description = content;
        } else if (name === 'author') {
          metadata.author = content;
        } else if (name === 'keywords') {
          metadata.keywords = content.split(',').map(k => k.trim());
        } else if (name === 'article:published_time' || name === 'datePublished') {
          metadata.publishDate = new Date(content).getTime();
        }

        // Open Graph tags
        if (name.startsWith('og:')) {
          const key = name.substring(3);
          metadata.ogData[key] = content;
        }

        // Twitter Card tags
        if (name.startsWith('twitter:')) {
          const key = name.substring(8);
          metadata.twitterData[key] = content;
        }
      });

      // Fallback to OG data
      if (!metadata.description && metadata.ogData.description) {
        metadata.description = metadata.ogData.description;
      }
      if (!metadata.author && metadata.ogData.author) {
        metadata.author = metadata.ogData.author;
      }

      // Extract from JSON-LD
      const jsonLdScripts = document.querySelectorAll('script[type="application/ld+json"]');
      jsonLdScripts.forEach(script => {
        try {
          const data = JSON.parse(script.textContent);
          if (data['@type'] === 'Article' || data['@type'] === 'NewsArticle') {
            if (data.author && !metadata.author) {
              metadata.author = typeof data.author === 'string' ? data.author : data.author.name;
            }
            if (data.datePublished && !metadata.publishDate) {
              metadata.publishDate = new Date(data.datePublished).getTime();
            }
          }
        } catch (e) {
          // Ignore JSON parse errors
        }
      });

      return metadata;
    }

    // Helper: Extract main text content
    function extractMainText() {
      // Try to find main content area
      const mainSelectors = [
        'article',
        'main',
        '[role="main"]',
        '.article-content',
        '.post-content',
        '.entry-content',
        '#content',
        '.content'
      ];

      let mainElement = null;
      for (const selector of mainSelectors) {
        mainElement = document.querySelector(selector);
        if (mainElement) break;
      }

      // Fallback to body
      if (!mainElement) {
        mainElement = document.body;
      }

      // Clone to avoid modifying the page
      const clone = mainElement.cloneNode(true);

      // Remove unwanted elements
      const unwantedSelectors = [
        'script',
        'style',
        'noscript',
        'iframe',
        'nav',
        'header',
        'footer',
        'aside',
        '.advertisement',
        '.ad',
        '.social-share',
        '.comments',
        '.related-posts'
      ];

      unwantedSelectors.forEach(selector => {
        clone.querySelectorAll(selector).forEach(el => el.remove());
      });

      // Get text content
      let text = clone.innerText || clone.textContent || '';

      // Clean up whitespace
      text = text
        .replace(/\s+/g, ' ')
        .replace(/\n\s*\n/g, '\n')
        .trim();

      // Limit length
      if (text.length > 50000) {
        text = text.substring(0, 50000);
      }

      return text;
    }

    // Helper: Extract media URLs
    function extractMedia() {
      const media = [];
      const seen = new Set();

      // Extract images
      document.querySelectorAll('img').forEach(img => {
        const src = img.src || img.dataset.src;
        if (src && !seen.has(src) && !src.startsWith('data:')) {
          // Skip tiny images (likely icons)
          if (img.naturalWidth > 100 && img.naturalHeight > 100) {
            seen.add(src);
            media.push({
              type: 'image',
              url: src,
              alt: img.alt || '',
              width: img.naturalWidth,
              height: img.naturalHeight
            });
          }
        }
      });

      // Extract videos
      document.querySelectorAll('video').forEach(video => {
        const src = video.src || video.currentSrc;
        if (src && !seen.has(src)) {
          seen.add(src);
          media.push({
            type: 'video',
            url: src,
            duration: video.duration || null,
            poster: video.poster || null
          });
        }
      });

      // Extract YouTube embeds
      document.querySelectorAll('iframe[src*="youtube.com"], iframe[src*="youtu.be"]').forEach(iframe => {
        const src = iframe.src;
        if (src && !seen.has(src)) {
          seen.add(src);
          const videoId = extractYouTubeId(src);
          media.push({
            type: 'video',
            url: src,
            platform: 'youtube',
            videoId: videoId,
            thumbnail: videoId ? `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg` : null
          });
        }
      });

      // Extract Vimeo embeds
      document.querySelectorAll('iframe[src*="vimeo.com"]').forEach(iframe => {
        const src = iframe.src;
        if (src && !seen.has(src)) {
          seen.add(src);
          media.push({
            type: 'video',
            url: src,
            platform: 'vimeo'
          });
        }
      });

      // Extract audio
      document.querySelectorAll('audio').forEach(audio => {
        const src = audio.src || audio.currentSrc;
        if (src && !seen.has(src)) {
          seen.add(src);
          media.push({
            type: 'audio',
            url: src,
            duration: audio.duration || null
          });
        }
      });

      return media;
    }

    // Helper: Extract YouTube video ID
    function extractYouTubeId(url) {
      const patterns = [
        /(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\n?#]+)/,
        /youtube\.com\/embed\/([^&\n?#]+)/
      ];

      for (const pattern of patterns) {
        const match = url.match(pattern);
        if (match) return match[1];
      }

      return null;
    }
  }

  /**
   * Calculate reading time
   * @param {string} text - Text content
   * @returns {number} Reading time in minutes
   */
  calculateReadingTime(text) {
    const wordsPerMinute = 200;
    const wordCount = this.countWords(text);
    return Math.ceil(wordCount / wordsPerMinute);
  }

  /**
   * Count words in text
   * @param {string} text - Text content
   * @returns {number} Word count
   */
  countWords(text) {
    if (!text) return 0;
    return text.trim().split(/\s+/).filter(word => word.length > 0).length;
  }

  /**
   * Extract domain from URL
   * @param {string} url - URL
   * @returns {string} Domain
   */
  extractDomain(url) {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname.replace(/^www\./, '');
    } catch (err) {
      return '';
    }
  }

  /**
   * Detect content type from extracted data
   * @param {Object} extractedContent - Extracted content data
   * @returns {ContentType} Content type
   */
  detectContentType(extractedContent) {
    const { text, metadata, media, rawHtml } = extractedContent;
    const url = extractedContent.url || '';

    // Check for video content
    if (this._isVideoPage(url, media, rawHtml)) {
      return 'video';
    }

    // Check for product pages
    if (this._isProductPage(metadata, rawHtml, url)) {
      return 'product';
    }

    // Check for social media
    if (this._isSocialMedia(url, metadata)) {
      return 'social';
    }

    // Check for documentation
    if (this._isDocumentation(url, metadata, text)) {
      return 'documentation';
    }

    // Check for article
    if (this._isArticle(metadata, text, rawHtml)) {
      return 'article';
    }

    return 'other';
  }

  /**
   * Check if page is a video page
   * @private
   */
  _isVideoPage(url, media, rawHtml) {
    // Check URL patterns
    const videoPatterns = [
      /youtube\.com\/watch/i,
      /youtu\.be\//i,
      /vimeo\.com\//i,
      /dailymotion\.com/i,
      /twitch\.tv/i,
      /netflix\.com\/watch/i,
      /hulu\.com\/watch/i
    ];

    if (videoPatterns.some(pattern => pattern.test(url))) {
      return true;
    }

    // Check for video embeds
    if (media && media.filter(m => m.type === 'video').length > 0) {
      return true;
    }

    // Check for video schema
    if (rawHtml && rawHtml.includes('"@type":"VideoObject"')) {
      return true;
    }

    return false;
  }

  /**
   * Check if page is a product page
   * @private
   */
  _isProductPage(metadata, rawHtml, url) {
    // Check for e-commerce domains
    const ecommercePatterns = [
      /amazon\./i,
      /ebay\./i,
      /etsy\./i,
      /shopify\./i,
      /walmart\./i,
      /target\./i,
      /bestbuy\./i,
      /aliexpress\./i
    ];

    if (ecommercePatterns.some(pattern => pattern.test(url))) {
      return true;
    }

    // Check for product schema
    if (rawHtml && (
      rawHtml.includes('"@type":"Product"') ||
      rawHtml.includes('"@type":"Offer"')
    )) {
      return true;
    }

    // Check Open Graph type
    if (metadata?.ogData?.type === 'product') {
      return true;
    }

    // Check for price indicators
    const pricePatterns = [
      /\$\d+\.\d{2}/,
      /€\d+\.\d{2}/,
      /£\d+\.\d{2}/,
      /price:/i,
      /add to cart/i,
      /buy now/i
    ];

    if (rawHtml && pricePatterns.some(pattern => pattern.test(rawHtml))) {
      // Additional check: must have product-related keywords
      const productKeywords = ['product', 'item', 'sku', 'cart', 'checkout'];
      if (productKeywords.some(keyword => rawHtml.toLowerCase().includes(keyword))) {
        return true;
      }
    }

    return false;
  }

  /**
   * Check if page is social media
   * @private
   */
  _isSocialMedia(url, metadata) {
    const socialPatterns = [
      /twitter\.com/i,
      /x\.com/i,
      /facebook\.com/i,
      /instagram\.com/i,
      /linkedin\.com/i,
      /reddit\.com/i,
      /tiktok\.com/i,
      /pinterest\.com/i,
      /snapchat\.com/i,
      /threads\.net/i
    ];

    if (socialPatterns.some(pattern => pattern.test(url))) {
      return true;
    }

    // Check Open Graph type
    if (metadata?.ogData?.type === 'article' && 
        socialPatterns.some(pattern => pattern.test(metadata.ogData.url || ''))) {
      return true;
    }

    return false;
  }

  /**
   * Check if page is documentation
   * @private
   */
  _isDocumentation(url, metadata, text) {
    // Check URL patterns
    const docPatterns = [
      /\/docs?\//i,
      /\/documentation/i,
      /\/api\//i,
      /\/reference/i,
      /\/guide/i,
      /\/tutorial/i,
      /readthedocs\.io/i,
      /github\.io/i
    ];

    if (docPatterns.some(pattern => pattern.test(url))) {
      return true;
    }

    // Check for documentation keywords in title
    const docKeywords = ['documentation', 'api reference', 'developer guide', 'docs'];
    const title = (metadata?.title || '').toLowerCase();
    if (docKeywords.some(keyword => title.includes(keyword))) {
      return true;
    }

    // Check for code blocks (common in documentation)
    if (text) {
      const codeBlockCount = (text.match(/```|<code>|<pre>/g) || []).length;
      if (codeBlockCount > 3) {
        return true;
      }
    }

    return false;
  }

  /**
   * Check if page is an article
   * @private
   */
  _isArticle(metadata, text, rawHtml) {
    // Check for article schema
    if (rawHtml && (
      rawHtml.includes('"@type":"Article"') ||
      rawHtml.includes('"@type":"NewsArticle"') ||
      rawHtml.includes('"@type":"BlogPosting"')
    )) {
      return true;
    }

    // Check Open Graph type
    if (metadata?.ogData?.type === 'article') {
      return true;
    }

    // Check for article metadata
    if (metadata?.author || metadata?.publishDate) {
      return true;
    }

    // Check text length (articles typically have substantial content)
    if (text && text.length > 1000) {
      const wordCount = text.trim().split(/\s+/).length;
      if (wordCount > 300) {
        return true;
      }
    }

    return false;
  }

  /**
   * Generate AI-powered summary
   * @param {string} text - Text to summarize
   * @returns {Promise<string>} Summary
   */
  async generateSummary(text) {
    if (!text || text.trim().length === 0) {
      return '';
    }

    try {
      // Limit text length for summarization
      const maxLength = 5000;
      const textToSummarize = text.length > maxLength 
        ? text.substring(0, maxLength) + '...'
        : text;

      // Use AI service if available
      if (this.aiService) {
        console.log('[ContentExtractor] Generating AI summary...');
        const summary = await this.aiService.summarize(textToSummarize, {
          type: 'tl;dr',
          length: 'medium'
        });
        
        // Ensure summary is around 200 words
        const words = summary.split(/\s+/);
        if (words.length > this.summaryLength) {
          return words.slice(0, this.summaryLength).join(' ') + '...';
        }
        
        return summary;
      }

      // Fallback to extractive summary
      return this._extractiveSummary(text);
    } catch (err) {
      console.error('[ContentExtractor] Summary generation failed:', err);
      return this._extractiveSummary(text);
    }
  }

  /**
   * Fallback extractive summary
   * @private
   */
  _extractiveSummary(text) {
    // Take first few sentences
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 20);
    const summary = sentences.slice(0, 5).join('. ').trim();
    
    // Limit to target word count
    const words = summary.split(/\s+/);
    if (words.length > this.summaryLength) {
      return words.slice(0, this.summaryLength).join(' ') + '...';
    }
    
    return summary + (summary.endsWith('.') ? '' : '.');
  }

  /**
   * Extract key entities from text
   * @param {string} text - Text to analyze
   * @param {Object} metadata - Page metadata
   * @returns {Promise<Entity[]>} Extracted entities
   */
  async extractEntities(text, metadata = {}) {
    const entities = [];

    try {
      // Extract from metadata first
      if (metadata.author) {
        entities.push({
          type: 'person',
          value: metadata.author,
          confidence: 0.9
        });
      }

      // Use AI for entity extraction if available
      if (this.aiService && this.aiService.geminiApiKey) {
        try {
          const aiEntities = await this._extractEntitiesWithAI(text);
          entities.push(...aiEntities);
        } catch (err) {
          console.warn('[ContentExtractor] AI entity extraction failed:', err);
        }
      }

      // Fallback to pattern-based extraction
      if (entities.length === 0) {
        const patternEntities = this._extractEntitiesWithPatterns(text);
        entities.push(...patternEntities);
      }

      // Deduplicate and limit
      return this._deduplicateEntities(entities).slice(0, 10);
    } catch (err) {
      console.error('[ContentExtractor] Entity extraction failed:', err);
      return [];
    }
  }

  /**
   * Extract entities using AI
   * @private
   */
  async _extractEntitiesWithAI(text) {
    const maxLength = 3000;
    const textToAnalyze = text.length > maxLength 
      ? text.substring(0, maxLength)
      : text;

    const prompt = `Extract key entities from this text. Return ONLY a JSON array with format: [{"type": "person|place|topic|product|organization", "value": "entity name", "confidence": 0.0-1.0}]. Limit to 10 most important entities.\n\nText: ${textToAnalyze}`;

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${this.aiService.geminiApiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [{ text: prompt }]
        }]
      })
    });

    if (!response.ok) {
      throw new Error(`Gemini API failed: ${response.status}`);
    }

    const data = await response.json();
    const resultText = data.candidates[0]?.content?.parts[0]?.text || '[]';
    
    // Extract JSON from response (may be wrapped in markdown)
    const jsonMatch = resultText.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }

    return [];
  }

  /**
   * Extract entities using patterns
   * @private
   */
  _extractEntitiesWithPatterns(text) {
    const entities = [];

    // Extract capitalized phrases (potential names/places)
    const capitalizedPattern = /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+\b/g;
    const matches = text.match(capitalizedPattern) || [];
    
    // Count frequency
    const frequency = {};
    matches.forEach(match => {
      frequency[match] = (frequency[match] || 0) + 1;
    });

    // Take most frequent as entities
    Object.entries(frequency)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .forEach(([value, count]) => {
        // Guess type based on context
        let type = 'topic';
        if (value.split(' ').length === 2) {
          type = 'person'; // Two-word capitalized = likely person
        }
        
        entities.push({
          type,
          value,
          confidence: Math.min(0.5 + (count * 0.1), 0.9)
        });
      });

    return entities;
  }

  /**
   * Deduplicate entities
   * @private
   */
  _deduplicateEntities(entities) {
    const seen = new Map();
    
    entities.forEach(entity => {
      const key = entity.value.toLowerCase();
      if (!seen.has(key) || seen.get(key).confidence < entity.confidence) {
        seen.set(key, entity);
      }
    });

    return Array.from(seen.values());
  }

  /**
   * Process complete content extraction with AI enhancements
   * @param {number} tabId - Tab ID
   * @param {string} url - Page URL
   * @returns {Promise<Object>} Complete extracted content
   */
  async processContent(tabId, url) {
    try {
      console.log('[ContentExtractor] Processing content for:', url);

      // Extract basic content
      const extracted = await this.extractFromPage(tabId);
      extracted.url = url;

      // Detect content type
      const contentType = this.detectContentType(extracted);
      console.log('[ContentExtractor] Detected content type:', contentType);

      // Generate summary
      const summary = await this.generateSummary(extracted.text);
      console.log('[ContentExtractor] Generated summary:', summary.substring(0, 100) + '...');

      // Extract entities
      const entities = await this.extractEntities(extracted.text, extracted.metadata);
      console.log('[ContentExtractor] Extracted entities:', entities.length);

      // Calculate metrics
      const wordCount = this.countWords(extracted.text);
      const readingTime = this.calculateReadingTime(extracted.text);
      const domain = this.extractDomain(url);

      // Build complete content object
      return {
        text: extracted.text,
        summary,
        entities,
        contentType,
        wordCount,
        metadata: {
          ...extracted.metadata,
          domain,
          readingTime
        },
        media: extracted.media || []
      };
    } catch (err) {
      console.error('[ContentExtractor] Content processing failed:', err);
      throw err;
    }
  }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.ContentExtractor = ContentExtractor;
}

