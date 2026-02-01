// IndexedDB Database Manager for Od Lagna

class DatabaseManager {
  constructor() {
    this.dbName = 'OdLagnaDB';
    this.version = 3; // Increment for schema changes - added activities table
    this.db = null;
  }

  /**
   * Initialize database connection
   * @returns {Promise<IDBDatabase>}
   */
  async init() {
    if (this.db) return this.db;

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        console.log('[Database] Connected successfully');
        resolve(this.db);
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        console.log('[Database] Upgrading schema from version', event.oldVersion, 'to', event.newVersion);

        // Seeds store
        if (!db.objectStoreNames.contains('seeds')) {
          const seedStore = db.createObjectStore('seeds', { keyPath: 'id', autoIncrement: true });
          seedStore.createIndex('url', 'url', { unique: false });
          seedStore.createIndex('timestamp', 'timestamp', { unique: false });
          seedStore.createIndex('domain', 'metadata.domain', { unique: false });
          seedStore.createIndex('contentType', 'content.contentType', { unique: false });
        }

        // Screenshots store
        if (!db.objectStoreNames.contains('screenshots')) {
          const screenshotStore = db.createObjectStore('screenshots', { keyPath: 'seedId' });
          screenshotStore.createIndex('timestamp', 'timestamp', { unique: false });
        }

        // Embeddings store
        if (!db.objectStoreNames.contains('embeddings')) {
          const embeddingStore = db.createObjectStore('embeddings', { keyPath: 'seedId' });
          embeddingStore.createIndex('timestamp', 'timestamp', { unique: false });
        }

        // Chat history store
        if (!db.objectStoreNames.contains('chatHistory')) {
          const chatStore = db.createObjectStore('chatHistory', { keyPath: 'id' });
          chatStore.createIndex('timestamp', 'timestamp', { unique: false });
          chatStore.createIndex('role', 'role', { unique: false });
        }

        // Vector index store
        if (!db.objectStoreNames.contains('vectorIndex')) {
          const vectorStore = db.createObjectStore('vectorIndex', { keyPath: 'seedId' });
          vectorStore.createIndex('timestamp', 'metadata.timestamp', { unique: false });
          vectorStore.createIndex('contentType', 'metadata.contentType', { unique: false });
        }

        // Settings store
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }

        // Activities store - for contextual activity summaries
        if (!db.objectStoreNames.contains('activities')) {
          const activityStore = db.createObjectStore('activities', { keyPath: 'id', autoIncrement: true });
          
          // Indexes for search and filtering
          activityStore.createIndex('url', 'url', { unique: false });
          activityStore.createIndex('timestamp', 'startTime', { unique: false });
          activityStore.createIndex('endTime', 'endTime', { unique: false });
          activityStore.createIndex('domain', 'domain', { unique: false });
          activityStore.createIndex('activityType', 'intent.type', { unique: false });
          
          // Full-text search indexes
          activityStore.createIndex('searchableText', 'searchableText', { unique: false });
          activityStore.createIndex('summaryText', 'summary.text', { unique: false });
          
          // Topic search
          activityStore.createIndex('topics', 'topicStrings', { unique: false, multiEntry: true });
          
          // Media search
          activityStore.createIndex('mediaTitles', 'mediaTitles', { unique: false, multiEntry: true });
          
          // Foreign key to seeds (stored as seedId field)
          activityStore.createIndex('seedId', 'seedId', { unique: false });
        }
      };
    });
  }

  /**
   * Add or update a seed
   * @param {EnhancedSeed} seed
   * @returns {Promise<number>} Seed ID
   */
  async saveSeed(seed) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['seeds'], 'readwrite');
      const store = transaction.objectStore('seeds');
      const request = store.put(seed);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get seed by ID
   * @param {number} id
   * @returns {Promise<EnhancedSeed>}
   */
  async getSeed(id) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['seeds'], 'readonly');
      const store = transaction.objectStore('seeds');
      const request = store.get(id);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get all seeds with optional filtering
   * @param {Object} options
   * @returns {Promise<EnhancedSeed[]>}
   */
  async getAllSeeds(options = {}) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['seeds'], 'readonly');
      const store = transaction.objectStore('seeds');
      const request = store.getAll();

      request.onsuccess = () => {
        let seeds = request.result;

        // Apply filters
        if (options.domain) {
          seeds = seeds.filter(s => s.metadata?.domain === options.domain);
        }
        if (options.contentType) {
          seeds = seeds.filter(s => s.content?.contentType === options.contentType);
        }
        if (options.startTime && options.endTime) {
          seeds = seeds.filter(s => s.timestamp >= options.startTime && s.timestamp <= options.endTime);
        }
        if (options.limit) {
          seeds = seeds.slice(0, options.limit);
        }

        resolve(seeds);
      };
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Delete seed by ID
   * @param {number} id
   * @returns {Promise<void>}
   */
  async deleteSeed(id) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['seeds'], 'readwrite');
      const store = transaction.objectStore('seeds');
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Save screenshot
   * @param {string} seedId
   * @param {Blob} fullSize
   * @param {string} thumbnail
   * @returns {Promise<void>}
   */
  async saveScreenshot(seedId, fullSize, thumbnail) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['screenshots'], 'readwrite');
      const store = transaction.objectStore('screenshots');
      const request = store.put({
        seedId,
        fullSize,
        thumbnail,
        timestamp: Date.now()
      });

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get screenshot
   * @param {string} seedId
   * @returns {Promise<{fullSize: Blob, thumbnail: string}>}
   */
  async getScreenshot(seedId) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['screenshots'], 'readonly');
      const store = transaction.objectStore('screenshots');
      const request = store.get(seedId);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Delete old screenshots keeping only the most recent N
   * @param {number} keepCount
   * @returns {Promise<number>} Number deleted
   */
  async cleanupScreenshots(keepCount = 1000) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['screenshots'], 'readwrite');
      const store = transaction.objectStore('screenshots');
      const index = store.index('timestamp');
      const request = index.openCursor(null, 'prev');

      let count = 0;
      let deleted = 0;

      request.onsuccess = (event) => {
        const cursor = event.target.result;
        if (cursor) {
          count++;
          if (count > keepCount) {
            cursor.delete();
            deleted++;
          }
          cursor.continue();
        } else {
          console.log(`[Database] Cleaned up ${deleted} old screenshots`);
          resolve(deleted);
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Save embedding
   * @param {string} seedId
   * @param {number[]} embedding
   * @returns {Promise<void>}
   */
  async saveEmbedding(seedId, embedding) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['embeddings'], 'readwrite');
      const store = transaction.objectStore('embeddings');
      const request = store.put({
        seedId,
        embedding,
        timestamp: Date.now()
      });

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get embedding
   * @param {string} seedId
   * @returns {Promise<number[]>}
   */
  async getEmbedding(seedId) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['embeddings'], 'readonly');
      const store = transaction.objectStore('embeddings');
      const request = store.get(seedId);

      request.onsuccess = () => resolve(request.result?.embedding);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Save chat message
   * @param {ChatMessage} message
   * @returns {Promise<void>}
   */
  async saveChatMessage(message) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['chatHistory'], 'readwrite');
      const store = transaction.objectStore('chatHistory');
      const request = store.put(message);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get chat history
   * @param {number} limit
   * @returns {Promise<ChatMessage[]>}
   */
  async getChatHistory(limit = 50) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['chatHistory'], 'readonly');
      const store = transaction.objectStore('chatHistory');
      const index = store.index('timestamp');
      const request = index.openCursor(null, 'prev');

      const messages = [];
      let count = 0;

      request.onsuccess = (event) => {
        const cursor = event.target.result;
        if (cursor && count < limit) {
          messages.push(cursor.value);
          count++;
          cursor.continue();
        } else {
          resolve(messages.reverse());
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clear chat history
   * @returns {Promise<void>}
   */
  async clearChatHistory() {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['chatHistory'], 'readwrite');
      const store = transaction.objectStore('chatHistory');
      const request = store.clear();

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Save vector index entry
   * @param {VectorIndex} entry
   * @returns {Promise<void>}
   */
  async saveVectorIndex(entry) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['vectorIndex'], 'readwrite');
      const store = transaction.objectStore('vectorIndex');
      const request = store.put(entry);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get all vector index entries
   * @returns {Promise<VectorIndex[]>}
   */
  async getAllVectorIndex() {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['vectorIndex'], 'readonly');
      const store = transaction.objectStore('vectorIndex');
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get setting value
   * @param {string} key
   * @returns {Promise<any>}
   */
  async getSetting(key) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['settings'], 'readonly');
      const store = transaction.objectStore('settings');
      const request = store.get(key);

      request.onsuccess = () => resolve(request.result?.value);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Save setting value
   * @param {string} key
   * @param {any} value
   * @returns {Promise<void>}
   */
  async saveSetting(key, value) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['settings'], 'readwrite');
      const store = transaction.objectStore('settings');
      const request = store.put({ key, value });

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Save activity record
   * @param {ActivityRecord} activity
   * @returns {Promise<number>} Activity ID
   */
  async saveActivity(activity) {
    const db = await this.init();
    
    // Prepare searchable text and indexed fields
    const preparedActivity = this._prepareActivityForStorage(activity);
    
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['activities'], 'readwrite');
      const store = transaction.objectStore('activities');
      const request = store.put(preparedActivity);

      request.onsuccess = () => {
        console.log('[Database] Activity saved with ID:', request.result);
        resolve(request.result);
      };
      request.onerror = () => {
        console.error('[Database] Error saving activity:', request.error);
        reject(request.error);
      };
    });
  }

  /**
   * Save multiple activities in a batch
   * @param {ActivityRecord[]} activities
   * @returns {Promise<number[]>} Array of activity IDs
   */
  async saveActivitiesBatch(activities) {
    const db = await this.init();
    
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['activities'], 'readwrite');
      const store = transaction.objectStore('activities');
      const ids = [];
      let completed = 0;
      
      transaction.oncomplete = () => {
        console.log(`[Database] Batch saved ${ids.length} activities`);
        resolve(ids);
      };
      
      transaction.onerror = () => {
        console.error('[Database] Batch save error:', transaction.error);
        reject(transaction.error);
      };
      
      activities.forEach(activity => {
        const preparedActivity = this._prepareActivityForStorage(activity);
        const request = store.put(preparedActivity);
        
        request.onsuccess = () => {
          ids.push(request.result);
          completed++;
        };
      });
    });
  }

  /**
   * Prepare activity for storage by creating indexed fields
   * @private
   */
  _prepareActivityForStorage(activity) {
    // Extract domain from URL
    let domain = '';
    try {
      domain = new URL(activity.url).hostname;
    } catch (e) {
      domain = activity.url;
    }
    
    // Create searchable text combining all relevant fields
    const searchableText = [
      activity.title || '',
      activity.summary?.text || '',
      activity.content?.text || '',
      ...(activity.topics || []).map(t => t.text),
      ...(activity.media || []).map(m => m.title)
    ].filter(Boolean).join(' ').toLowerCase();
    
    // Extract topic strings for multi-entry index
    const topicStrings = (activity.topics || []).map(t => t.text.toLowerCase());
    
    // Extract media titles for multi-entry index
    const mediaTitles = (activity.media || []).map(m => m.title).filter(Boolean);
    
    return {
      ...activity,
      domain,
      searchableText,
      topicStrings,
      mediaTitles
    };
  }

  /**
   * Get activity by ID
   * @param {number} id
   * @returns {Promise<ActivityRecord>}
   */
  async getActivity(id) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['activities'], 'readonly');
      const store = transaction.objectStore('activities');
      const request = store.get(id);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get all activities with optional filtering
   * @param {Object} options
   * @returns {Promise<ActivityRecord[]>}
   */
  async getAllActivities(options = {}) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['activities'], 'readonly');
      const store = transaction.objectStore('activities');
      
      let request;
      
      // Use appropriate index if filtering
      if (options.domain) {
        const index = store.index('domain');
        request = index.getAll(options.domain);
      } else if (options.activityType) {
        const index = store.index('activityType');
        request = index.getAll(options.activityType);
      } else if (options.seedId) {
        const index = store.index('seedId');
        request = index.getAll(options.seedId);
      } else {
        request = store.getAll();
      }

      request.onsuccess = () => {
        let activities = request.result;

        // Apply additional filters
        if (options.startTime && options.endTime) {
          activities = activities.filter(a => 
            a.startTime >= options.startTime && a.startTime <= options.endTime
          );
        }
        
        if (options.url) {
          activities = activities.filter(a => a.url === options.url);
        }
        
        // Sort by timestamp descending (most recent first)
        activities.sort((a, b) => b.startTime - a.startTime);
        
        if (options.limit) {
          activities = activities.slice(0, options.limit);
        }

        resolve(activities);
      };
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Delete activity by ID
   * @param {number} id
   * @returns {Promise<void>}
   */
  async deleteActivity(id) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['activities'], 'readwrite');
      const store = transaction.objectStore('activities');
      const request = store.delete(id);

      request.onsuccess = () => {
        console.log('[Database] Activity deleted:', id);
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Delete multiple activities by date range
   * @param {number} startTime
   * @param {number} endTime
   * @returns {Promise<number>} Number of activities deleted
   */
  async deleteActivitiesByDateRange(startTime, endTime) {
    const db = await this.init();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['activities'], 'readwrite');
      const store = transaction.objectStore('activities');
      const index = store.index('timestamp');
      const range = IDBKeyRange.bound(startTime, endTime);
      const request = index.openCursor(range);

      let deleted = 0;

      request.onsuccess = (event) => {
        const cursor = event.target.result;
        if (cursor) {
          cursor.delete();
          deleted++;
          cursor.continue();
        } else {
          console.log(`[Database] Deleted ${deleted} activities in date range`);
          resolve(deleted);
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Update activity with seed ID (link activity to seed)
   * @param {number} activityId
   * @param {number} seedId
   * @returns {Promise<void>}
   */
  async linkActivityToSeed(activityId, seedId) {
    const activity = await this.getActivity(activityId);
    if (!activity) {
      throw new Error(`Activity ${activityId} not found`);
    }
    
    activity.seedId = seedId;
    await this.saveActivity(activity);
  }

  /**
   * Search activities using full-text search
   * @param {string} query - Search query
   * @param {Object} options - Search options
   * @returns {Promise<ActivityRecord[]>}
   */
  async searchActivities(query, options = {}) {
    const db = await this.init();
    
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['activities'], 'readonly');
      const store = transaction.objectStore('activities');
      const request = store.getAll();

      request.onsuccess = () => {
        let activities = request.result;
        
        // Normalize query
        const normalizedQuery = query.toLowerCase().trim();
        const queryTerms = normalizedQuery.split(/\s+/).filter(Boolean);
        
        // Score and filter activities
        const scoredActivities = activities.map(activity => {
          const score = this._calculateSearchScore(activity, queryTerms, normalizedQuery);
          return { activity, score };
        })
        .filter(item => item.score > 0)
        .sort((a, b) => b.score - a.score);
        
        // Apply filters
        let filtered = scoredActivities.map(item => item.activity);
        
        if (options.activityType) {
          filtered = filtered.filter(a => a.intent?.type === options.activityType);
        }
        
        if (options.startTime && options.endTime) {
          filtered = filtered.filter(a => 
            a.startTime >= options.startTime && a.startTime <= options.endTime
          );
        }
        
        if (options.topics && options.topics.length > 0) {
          filtered = filtered.filter(a => 
            a.topicStrings?.some(t => options.topics.includes(t))
          );
        }
        
        if (options.domain) {
          filtered = filtered.filter(a => a.domain === options.domain);
        }
        
        // Apply limit
        if (options.limit) {
          filtered = filtered.slice(0, options.limit);
        }
        
        resolve(filtered);
      };
      
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Calculate search relevance score for an activity
   * @private
   */
  _calculateSearchScore(activity, queryTerms, fullQuery) {
    let score = 0;
    const searchableText = activity.searchableText || '';
    
    // Exact phrase match (highest weight)
    if (searchableText.includes(fullQuery)) {
      score += 10;
    }
    
    // Title match (high weight)
    const title = (activity.title || '').toLowerCase();
    if (title.includes(fullQuery)) {
      score += 8;
    }
    queryTerms.forEach(term => {
      if (title.includes(term)) {
        score += 3;
      }
    });
    
    // Summary match (high weight)
    const summary = (activity.summary?.text || '').toLowerCase();
    if (summary.includes(fullQuery)) {
      score += 7;
    }
    queryTerms.forEach(term => {
      if (summary.includes(term)) {
        score += 2.5;
      }
    });
    
    // Topic match (medium weight)
    const topicStrings = activity.topicStrings || [];
    topicStrings.forEach(topic => {
      if (topic.includes(fullQuery)) {
        score += 5;
      }
      queryTerms.forEach(term => {
        if (topic.includes(term)) {
          score += 2;
        }
      });
    });
    
    // Media title match (medium weight)
    const mediaTitles = activity.mediaTitles || [];
    mediaTitles.forEach(mediaTitle => {
      const normalizedMedia = mediaTitle.toLowerCase();
      if (normalizedMedia.includes(fullQuery)) {
        score += 5;
      }
      queryTerms.forEach(term => {
        if (normalizedMedia.includes(term)) {
          score += 2;
        }
      });
    });
    
    // Content match (lower weight)
    queryTerms.forEach(term => {
      if (searchableText.includes(term)) {
        score += 1;
      }
    });
    
    // Boost recent activities
    const ageInDays = (Date.now() - activity.startTime) / (1000 * 60 * 60 * 24);
    if (ageInDays < 7) {
      score *= 1.2; // 20% boost for activities within last week
    } else if (ageInDays < 30) {
      score *= 1.1; // 10% boost for activities within last month
    }
    
    // Boost high engagement activities
    if (activity.engagement) {
      const engagementScore = (
        (activity.engagement.scrollDepth / 100) * 0.3 +
        Math.min(activity.engagement.interactionCount / 20, 1) * 0.3 +
        Math.min(activity.engagement.timeOnPage / 300000, 1) * 0.4 // 5 minutes max
      );
      score *= (1 + engagementScore * 0.3); // Up to 30% boost
    }
    
    return score;
  }

  /**
   * Search activities by topic
   * @param {string} topic - Topic to search for
   * @param {Object} options - Search options
   * @returns {Promise<ActivityRecord[]>}
   */
  async searchActivitiesByTopic(topic, options = {}) {
    const db = await this.init();
    
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['activities'], 'readonly');
      const store = transaction.objectStore('activities');
      const index = store.index('topics');
      const request = index.getAll(topic.toLowerCase());

      request.onsuccess = () => {
        let activities = request.result;
        
        // Sort by relevance and recency
        activities.sort((a, b) => {
          // Find topic relevance
          const aRelevance = a.topics?.find(t => t.text.toLowerCase() === topic.toLowerCase())?.relevance || 0;
          const bRelevance = b.topics?.find(t => t.text.toLowerCase() === topic.toLowerCase())?.relevance || 0;
          
          if (Math.abs(aRelevance - bRelevance) > 0.1) {
            return bRelevance - aRelevance;
          }
          
          // If similar relevance, sort by recency
          return b.startTime - a.startTime;
        });
        
        if (options.limit) {
          activities = activities.slice(0, options.limit);
        }
        
        resolve(activities);
      };
      
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Search activities by media title
   * @param {string} mediaTitle - Media title to search for
   * @param {Object} options - Search options
   * @returns {Promise<ActivityRecord[]>}
   */
  async searchActivitiesByMedia(mediaTitle, options = {}) {
    const db = await this.init();
    
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['activities'], 'readonly');
      const store = transaction.objectStore('activities');
      const index = store.index('mediaTitles');
      const request = index.getAll(mediaTitle);

      request.onsuccess = () => {
        let activities = request.result;
        
        // Sort by recency
        activities.sort((a, b) => b.startTime - a.startTime);
        
        if (options.limit) {
          activities = activities.slice(0, options.limit);
        }
        
        resolve(activities);
      };
      
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get activity statistics
   * @returns {Promise<Object>}
   */
  async getActivityStats() {
    const db = await this.init();
    
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['activities'], 'readonly');
      const store = transaction.objectStore('activities');
      const request = store.getAll();

      request.onsuccess = () => {
        const activities = request.result;
        
        const stats = {
          totalActivities: activities.length,
          totalTimeSpent: activities.reduce((sum, a) => sum + (a.duration || 0), 0),
          byActivityType: {},
          byDomain: {},
          topTopics: {},
          mediaConsumed: activities.reduce((sum, a) => sum + (a.media?.length || 0), 0)
        };
        
        activities.forEach(activity => {
          // Count by activity type
          const type = activity.intent?.type || 'unknown';
          stats.byActivityType[type] = (stats.byActivityType[type] || 0) + 1;
          
          // Count by domain
          if (activity.domain) {
            stats.byDomain[activity.domain] = (stats.byDomain[activity.domain] || 0) + 1;
          }
          
          // Count topics
          (activity.topicStrings || []).forEach(topic => {
            stats.topTopics[topic] = (stats.topTopics[topic] || 0) + 1;
          });
        });
        
        resolve(stats);
      };
      
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Close database connection
   */
  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
      console.log('[Database] Connection closed');
    }
  }
}

// Create singleton instance
const db = new DatabaseManager();

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.DatabaseManager = db;
}

// Also export to self for service worker context
if (typeof self !== 'undefined') {
  self.DatabaseManager = db;
}
