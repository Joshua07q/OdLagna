// Od Lagna - Modern Popup with State Management

// State Management
class AppState {
  constructor() {
    this.seeds = [];
    this.filteredSeeds = [];
    this.walletAddress = null;
    this.blockchainService = null;
    this.currentFilter = 'all';
    this.searchQuery = '';
    this.stats = {
      total: 0,
      today: 0,
      blockchain: 0
    };
  }

  setSeeds(seeds) {
    this.seeds = seeds;
    this.updateStats();
    this.applyFilters();
  }

  setWalletAddress(address) {
    this.walletAddress = address;
  }

  setFilter(filter) {
    this.currentFilter = filter;
    this.applyFilters();
  }

  async setSearchQuery(query) {
    this.searchQuery = query.toLowerCase();
    await this.applyFilters();
  }

  async applyFilters() {
    let filtered = [...this.seeds];

    // Apply semantic search if query is present and vector search is available
    if (this.searchQuery && window.VectorSearchService) {
      try {
        // Use semantic search
        const results = await window.VectorSearchService.search(this.searchQuery, {
          limit: 50,
          threshold: 0.3, // Lower threshold for more results
          timeRange: this.getTimeRangeForFilter(),
          contentTypes: this.getContentTypesForFilter()
        });
        
        if (results && results.length > 0) {
          // Map results to seeds with similarity scores
          filtered = results.map(result => ({
            ...result.seed,
            similarityScore: result.score
          }));
          
          // Sort by similarity score
          filtered.sort((a, b) => (b.similarityScore || 0) - (a.similarityScore || 0));
        } else {
          // Fallback to keyword search
          filtered = this.keywordSearch(filtered, this.searchQuery);
        }
      } catch (err) {
        console.error('[AppState] Semantic search failed, using keyword search:', err);
        // Fallback to keyword search
        filtered = this.keywordSearch(filtered, this.searchQuery);
      }
    } else if (this.searchQuery) {
      // Use keyword search if vector search not available
      filtered = this.keywordSearch(filtered, this.searchQuery);
    }

    // Apply time filter (defensive against missing/invalid timestamps)
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);

    const parseTimestamp = (seed) => {
      if (!seed || seed.timestamp == null) return null;
      const ts = Number(seed.timestamp);
      if (!Number.isFinite(ts)) return null;
      return new Date(ts);
    };

    switch (this.currentFilter) {
      case 'today':
        filtered = filtered.filter(seed => {
          const ts = parseTimestamp(seed);
          return ts && ts >= today;
        });
        break;
      case 'week':
        filtered = filtered.filter(seed => {
          const ts = parseTimestamp(seed);
          return ts && ts >= weekAgo;
        });
        break;
      case 'blockchain':
        filtered = filtered.filter(seed => seed.onChain);
        break;
    }

    this.filteredSeeds = filtered;
  }

  keywordSearch(seeds, query) {
    const q = (query || '').toLowerCase();

    return seeds.filter(seed => {
      const title = (seed.title || '').toLowerCase();
      const url = (seed.url || '').toLowerCase();
      const summary = seed.content?.summary ? seed.content.summary.toLowerCase() : '';
      const text = seed.content?.text ? seed.content.text.toLowerCase() : '';
      
      const titleMatch = title.includes(q);
      const urlMatch = url.includes(q);
      const summaryMatch = summary.includes(q);
      const textMatch = text.includes(q);
      
      return titleMatch || urlMatch || summaryMatch || textMatch;
    });
  }

  getTimeRangeForFilter() {
    const now = Date.now();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;

    switch (this.currentFilter) {
      case 'today':
        return { start: today.getTime(), end: now };
      case 'week':
        return { start: weekAgo, end: now };
      default:
        return null;
    }
  }

  getContentTypesForFilter() {
    // Could be extended to filter by content type
    return null;
  }

  updateStats() {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const parseTimestamp = (seed) => {
      if (!seed || seed.timestamp == null) return null;
      const ts = Number(seed.timestamp);
      if (!Number.isFinite(ts)) return null;
      return new Date(ts);
    };

    this.stats.total = this.seeds.length;
    this.stats.today = this.seeds.filter(seed => {
      const ts = parseTimestamp(seed);
      return ts && ts >= today;
    }).length;
    this.stats.blockchain = this.seeds.filter(seed => seed.onChain).length;
  }
}

// UI Manager
class UIManager {
  constructor(state) {
    this.state = state;
    this.elements = {};
    this.initElements();
  }

  initElements() {
    this.elements = {
      seedsList: document.getElementById('seeds-list'),
      searchInput: document.getElementById('seed-search'),
      totalSeeds: document.getElementById('total-seeds'),
      todaySeeds: document.getElementById('today-seeds'),
      blockchainSeeds: document.getElementById('blockchain-seeds'),
      walletAddress: document.getElementById('wallet-address'),
      walletStatus: document.getElementById('wallet-status'),
      connectBtn: document.getElementById('connect-wallet'),
      filterChips: document.querySelectorAll('.filter-chip'),
      aiModal: document.getElementById('ai-modal'),
      aiResult: document.getElementById('ai-result'),
      modalTitle: document.getElementById('modal-title')
    };
  }

  updateStats() {
    this.elements.totalSeeds.textContent = this.state.stats.total;
    this.elements.todaySeeds.textContent = this.state.stats.today;
    this.elements.blockchainSeeds.textContent = this.state.stats.blockchain;
  }

  updateWalletUI(status = { address: null, loading: false, error: null }) {
    const { address, loading, error } = status;
    
    if (loading) {
      this.elements.connectBtn.innerHTML = '<span class="spinner"></span>';
      this.elements.connectBtn.disabled = true;
      this.elements.walletAddress.textContent = 'Connecting...';
      this.elements.walletStatus.classList.remove('connected', 'error');
      return;
    }

    if (error) {
      this.elements.connectBtn.textContent = 'Retry';
      this.elements.connectBtn.disabled = false;
      this.elements.walletAddress.textContent = error;
      this.elements.walletStatus.classList.add('error');
      this.elements.walletStatus.classList.remove('connected');
      this.showToast(error, 'error');
      return;
    }

    if (address) {
      this.elements.walletAddress.textContent = `${address.slice(0, 6)}...${address.slice(-4)}`;
      this.elements.connectBtn.textContent = '✓ Connected';
      this.elements.connectBtn.disabled = true;
      this.elements.walletStatus.classList.add('connected');
      this.elements.walletStatus.classList.remove('error');
    } else {
      this.elements.walletAddress.textContent = 'Not Connected';
      this.elements.connectBtn.textContent = 'Connect';
      this.elements.connectBtn.disabled = false;
      this.elements.walletStatus.classList.remove('connected', 'error');
    }
  }

  renderSeeds() {
    const seeds = this.state.filteredSeeds;
    
    if (seeds.length === 0) {
      this.elements.seedsList.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🌱</div>
          <div class="empty-state-text">No seeds found</div>
          <div class="empty-state-subtext">Start browsing to capture your web memory</div>
        </div>
      `;
      return;
    }

    const groups = this.groupSeedsByDate(seeds);
    let html = '';

    Object.entries(groups).forEach(([date, items]) => {
      html += `<div class="seed-group">
        <div class="seed-date">${date}</div>
        <ul>`;
      
      items.forEach((seed, i) => {
        const seedId = seed.id || seed.url || `seed_${i}`;
        const onChainBadge = seed.onChain ? '<span style="color:#10b981;font-size:0.75rem;">⛓️ On-Chain</span>' : '';
        const tagBadge = seed.tag ? `<span style="background:rgba(37,99,235,0.2);color:#60a5fa;padding:0.25rem 0.5rem;border-radius:6px;font-size:0.75rem;margin-left:0.5rem;">${this.escapeHtml(seed.tag)}</span>` : '';

        const safeTitle = seed.title || seed.url || 'Untitled seed';
        const safeUrl = seed.url || '';
        const safeTimestamp = (() => {
          if (seed.timestamp == null) return null;
          const ts = Number(seed.timestamp);
          return Number.isFinite(ts) ? ts : null;
        })();
        
        // Content type indicator
        const contentType = seed.content?.contentType || 'other';
        const contentTypeIcons = {
          article: '📄',
          video: '🎥',
          product: '🛍️',
          social: '💬',
          documentation: '📚',
          other: '🌐'
        };
        const contentTypeIcon = contentTypeIcons[contentType] || contentTypeIcons.other;
        const contentTypeBadge = `<span style="background:rgba(99,102,241,0.2);color:#818cf8;padding:0.25rem 0.5rem;border-radius:6px;font-size:0.75rem;" title="${contentType}">${contentTypeIcon} ${contentType}</span>`;
        
        // Processing status indicator
        let processingBadge = '';
        if (seed.processing) {
          const isProcessing = Object.values(seed.processing).some(status => status === 'pending');
          const hasFailed = Object.values(seed.processing).some(status => status === 'failed');
          
          if (isProcessing) {
            processingBadge = '<span style="color:#f59e0b;font-size:0.75rem;" title="Processing...">⏳ Processing</span>';
          } else if (hasFailed) {
            processingBadge = '<span style="color:#ef4444;font-size:0.75rem;" title="Some processing failed">⚠️ Partial</span>';
          }
        }
        
        // Screenshot thumbnail
        let thumbnailHtml = '';
        if (seed.screenshot?.thumbnail) {
          thumbnailHtml = `
            <div class="seed-thumbnail" style="width:120px;height:80px;border-radius:8px;overflow:hidden;margin-right:1rem;flex-shrink:0;background:#1a1d26;">
              <img src="${seed.screenshot.thumbnail}" alt="Screenshot" style="width:100%;height:100%;object-fit:cover;" />
            </div>
          `;
        } else if (seed.processing?.screenshot === 'pending') {
          thumbnailHtml = `
            <div class="seed-thumbnail" style="width:120px;height:80px;border-radius:8px;overflow:hidden;margin-right:1rem;flex-shrink:0;background:#1a1d26;display:flex;align-items:center;justify-content:center;">
              <span class="spinner" style="width:20px;height:20px;"></span>
            </div>
          `;
        }
        
        // Content summary
        let summaryHtml = '';
        if (seed.content?.summary) {
          const summary = seed.content.summary.length > 150 
            ? seed.content.summary.substring(0, 150) + '...' 
            : seed.content.summary;
          summaryHtml = `
            <div style="color:#9CA3AF;font-size:0.875rem;margin:0.5rem 0;line-height:1.4;">
              ${this.escapeHtml(summary)}
            </div>
          `;
        }
        
        // Similarity score (if available from search)
        let similarityBadge = '';
        if (seed.similarityScore !== undefined) {
          const scorePercent = Math.round(seed.similarityScore * 100);
          similarityBadge = `<span style="background:rgba(16,185,129,0.2);color:#10b981;padding:0.25rem 0.5rem;border-radius:6px;font-size:0.75rem;" title="Similarity score">${scorePercent}% match</span>`;
        }
        
        html += `
          <li data-seed-id="${seedId}" style="display:flex;padding:1rem;border-radius:8px;background:rgba(255,255,255,0.02);margin-bottom:0.75rem;">
            ${thumbnailHtml}
            <div style="flex:1;min-width:0;">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:0.5rem;gap:0.5rem;">
                <strong style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;">${this.escapeHtml(safeTitle)}</strong>
                <div style="display:flex;gap:0.5rem;align-items:center;flex-wrap:wrap;justify-content:flex-end;">
                  ${contentTypeBadge}
                  ${tagBadge}
                  ${similarityBadge}
                  ${onChainBadge}
                  ${processingBadge}
                </div>
              </div>
              ${summaryHtml}
              <div style="color:#6B7280;font-size:0.875rem;margin:0.5rem 0;word-break:break-all;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                ${this.escapeHtml(safeUrl)}
              </div>
              <div class="ai-actions">
                ${(() => {
                  const seedJson = JSON.stringify(seed).replace(/'/g, "&apos;");
                  return `
                    <button class="ai-btn" data-action="summarize" data-seed='${seedJson}'>✨ Summarize</button>
                    <button class="ai-btn" data-action="translate" data-seed='${seedJson}'>🌐 Translate</button>
                    <button class="ai-btn" data-action="rewrite" data-seed='${seedJson}'>✍️ Rewrite</button>
                    <button class="ai-btn" data-action="proofread" data-seed='${seedJson}'>📝 Proofread</button>
                  `;
                })()}
              </div>
              <small>${safeTimestamp ? new Date(safeTimestamp).toLocaleTimeString() : ''}</small>
            </div>
          </li>
        `;
      });
      
      html += '</ul></div>';
    });

    this.elements.seedsList.innerHTML = html;
    this.attachAIListeners();
  }

  groupSeedsByDate(seeds) {
    const groups = {};
    seeds.forEach(seed => {
      if (seed.timestamp == null) {
        if (!groups['Unknown date']) groups['Unknown date'] = [];
        groups['Unknown date'].push(seed);
        return;
      }

      const ts = Number(seed.timestamp);
      if (!Number.isFinite(ts)) {
        if (!groups['Unknown date']) groups['Unknown date'] = [];
        groups['Unknown date'].push(seed);
        return;
      }

      const date = new Date(ts).toLocaleDateString();
      if (!groups[date]) groups[date] = [];
      groups[date].push(seed);
    });
    return groups;
  }

  escapeHtml(text) {
    if (text == null) return '';
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  attachAIListeners() {
    document.querySelectorAll('.ai-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const action = e.target.dataset.action;
        const seed = JSON.parse(e.target.dataset.seed);
        await this.handleAIAction(action, seed);
      });
    });

    // Add context menu to seed items
    document.querySelectorAll('#seeds-list li').forEach(li => {
      li.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const seedId = li.dataset.seedId;
        const seed = this.state.filteredSeeds.find(s => {
          const id = s.id || s.url || '';
          return id === seedId;
        });
        if (seed && window.ContextMenu) {
          const walletConnected = !!this.state.walletAddress;
          window.ContextMenu.show(e.clientX, e.clientY, seed, { walletConnected });
        }
      });

      // Add click handler to show recommendations
      li.addEventListener('click', async (e) => {
        // Don't trigger if clicking on buttons
        if (e.target.closest('.ai-btn')) return;
        
        const seedId = li.dataset.seedId;
        const seed = this.state.filteredSeeds.find(s => {
          const id = s.id || s.url || '';
          return id === seedId;
        });
        
        if (seed) {
          await this.showRecommendations(seed);
        }
      });

      // Add hover effect
      li.style.cursor = 'pointer';
    });
  }

  async showRecommendations(seed) {
    const recommendationsSection = document.getElementById('recommendations-section');
    const recommendationsList = document.getElementById('recommendations-list');
    
    if (!recommendationsSection || !recommendationsList) return;
    
    // Show section with loading state
    recommendationsSection.style.display = 'block';
    recommendationsList.innerHTML = `
      <div class="recommendations-loading">
        <div class="spinner"></div>
        <p>Finding related seeds...</p>
      </div>
    `;

    try {
      // Get recommendations from engine
      if (!window.RecommendationEngine) {
        throw new Error('Recommendation engine not available');
      }

      const seedId = seed.id || seed.url;
      const recommendations = await window.RecommendationEngine.getRecommendations(seedId);

      if (recommendations.length === 0) {
        recommendationsList.innerHTML = `
          <div class="recommendations-empty">
            No related seeds found. Keep browsing to build connections!
          </div>
        `;
        return;
      }

      // Render recommendations
      let html = '';
      recommendations.forEach(rec => {
        const recSeedId = rec.seed.id || rec.seed.url;
        html += `
          <div class="recommendation-item" data-seed-id="${recSeedId}">
            <div class="recommendation-content">
              <div class="recommendation-title">${this.escapeHtml(rec.seed.title)}</div>
              <div class="recommendation-url">${this.escapeHtml(rec.seed.url)}</div>
              <div class="recommendation-reason">${rec.reason}</div>
            </div>
            <div class="recommendation-score">${rec.displayScore}</div>
          </div>
        `;
      });

      recommendationsList.innerHTML = html;

      // Add click handlers to recommendations
      document.querySelectorAll('.recommendation-item').forEach(item => {
        item.addEventListener('click', () => {
          const seedId = item.dataset.seedId;
          const recSeed = recommendations.find(r => {
            const id = r.seed.id || r.seed.url;
            return id === seedId;
          });
          
          if (recSeed && recSeed.seed.url) {
            chrome.tabs.create({ url: recSeed.seed.url });
            
            // Track analytics
            if (window.Analytics) {
              window.Analytics.track('recommendation_clicked', { seedId });
            }
          }
        });
      });

      // Track analytics
      if (window.Analytics) {
        window.Analytics.track('recommendations_shown', {
          seedId: seedId,
          count: recommendations.length
        });
      }
    } catch (err) {
      console.error('[UIManager] Error showing recommendations:', err);
      recommendationsList.innerHTML = `
        <div class="recommendations-empty">
          Unable to load recommendations. ${err.message}
        </div>
      `;
    }
  }

  async handleAIAction(action, seed) {
    const titles = {
      summarize: '✨ Summary',
      translate: '🌐 Translation',
      rewrite: '✍️ Rewrite',
      proofread: '📝 Proofread'
    };

    this.elements.modalTitle.textContent = titles[action] || 'AI Processing';
    this.elements.aiResult.innerHTML = '<div style="text-align:center;padding:2rem;"><span class="spinner"></span><p style="margin-top:1rem;color:#9CA3AF;">Fetching page content...</p></div>';
    this.showModal(this.elements.aiModal);

    try {
      // Get page content if available
      let content = `Title: ${seed.title}\nURL: ${seed.url}`;
      
      // Try to get actual page content from the seed
      if (seed.content) {
        content = `Title: ${seed.title}\n\nContent:\n${seed.content}`;
      } else {
        // Try to fetch content from active tab
        try {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (tab && tab.url === seed.url) {
            // Get content from current page
            const response = await chrome.tabs.sendMessage(tab.id, {
              action: 'getPageContent'
            });
            if (response && response.content) {
              content = `Title: ${seed.title}\n\nContent:\n${response.content}`;
            }
          }
        } catch (fetchErr) {
          console.warn('Could not fetch page content:', fetchErr);
        }
      }

      this.elements.aiResult.innerHTML = '<div style="text-align:center;padding:2rem;"><span class="spinner"></span><p style="margin-top:1rem;color:#9CA3AF;">Processing with AI...</p></div>';

      let result;
      switch (action) {
        case 'summarize':
          result = await this.callAI('summarize', content);
          break;
        case 'translate':
          result = await this.callAI('translate', content, 'es');
          break;
        case 'rewrite':
          result = await this.callAI('rewrite', content);
          break;
        case 'proofread':
          result = await this.callAI('proofread', content);
          break;
      }

      // Check if result is HTML (from comparison mode)
      if (result && result.startsWith('<div')) {
        this.elements.aiResult.innerHTML = result;
      } else {
        this.elements.aiResult.innerHTML = `<div style="line-height:1.6;color:#E6E7E9;">${this.escapeHtml(result)}</div>`;
      }
    } catch (err) {
      console.error('AI Action error:', err);
      
      // Show error with helpful instructions
      const errorHtml = `
        <div style="color:#ef4444;margin-bottom:1rem;">
          ❌ ${this.escapeHtml(err.message.split('\n')[0])}
        </div>
        ${err.message.includes('chrome://flags') ? `
          <div style="background:rgba(37,99,235,0.1);border:1px solid rgba(37,99,235,0.2);border-radius:8px;padding:1rem;margin-top:1rem;">
            <div style="font-weight:600;margin-bottom:0.5rem;color:#60a5fa;">💡 How to Enable Chrome AI:</div>
            <ol style="margin:0.5rem 0;padding-left:1.5rem;color:#9CA3AF;font-size:0.875rem;line-height:1.6;">
              <li>Open <code style="background:rgba(0,0,0,0.3);padding:0.125rem 0.25rem;border-radius:4px;">chrome://flags</code> in a new tab</li>
              <li>Enable these flags:
                <ul style="margin:0.25rem 0;padding-left:1rem;">
                  <li><strong>Prompt API for Gemini Nano</strong></li>
                  <li><strong>Summarization API for Gemini Nano</strong></li>
                  <li><strong>Writer API for Gemini Nano</strong></li>
                  <li><strong>Rewriter API for Gemini Nano</strong></li>
                </ul>
              </li>
              <li>Restart Chrome</li>
              <li>Wait for Gemini Nano model to download (first use)</li>
            </ol>
            <div style="margin-top:0.75rem;font-size:0.875rem;color:#9CA3AF;">
              <strong>Or</strong> add your <a href="#" id="open-settings-link" style="color:#60a5fa;">Gemini API key in Settings</a> (works immediately!)
            </div>
            <div style="margin-top:0.5rem;font-size:0.75rem;color:#6B7280;">
              Note: Chrome AI is experimental and may not be available in all Chrome versions.
            </div>
          </div>
        ` : ''}
      `;
      
      this.elements.aiResult.innerHTML = errorHtml;
      
      // Add click handler for settings link
      const settingsLink = this.elements.aiResult.querySelector('#open-settings-link');
      if (settingsLink) {
        settingsLink.addEventListener('click', (e) => {
          e.preventDefault();
          this.hideModal(this.elements.aiModal);
          if (window.SettingsPanel) {
            window.SettingsPanel.showPanel();
          }
        });
      }
    }
  }

  async callAI(action, content, ...args) {
    // Check AI provider setting
    const settings = window.SettingsPanel ? window.SettingsPanel.getAllSettings() : { aiProvider: 'auto' };
    const aiProvider = settings.aiProvider || 'auto';

    // Use AIService if available
    if (window.AIService) {
      try {
        // If "both" mode, get results from both providers
        if (aiProvider === 'both') {
          return await this.callBothAI(action, content, ...args);
        }

        // Set provider preference
        window.AIService.preferredProvider = aiProvider;

        switch (action) {
          case 'summarize':
            return await window.AIService.summarize(content);
          case 'translate':
            const targetLang = args[0] || 'es';
            return await window.AIService.translate(content, targetLang);
          case 'rewrite':
            return await window.AIService.rewrite(content);
          case 'proofread':
            // Proofread is similar to rewrite with formal tone
            return await window.AIService.rewrite(content, { tone: 'formal' });
          default:
            throw new Error('Unknown AI action');
        }
      } catch (err) {
        console.error('AI Service error:', err);
        throw err;
      }
    }
    
    throw new Error('AI Service not available');
  }

  async callBothAI(action, content, ...args) {
    const results = {
      chrome: null,
      gemini: null,
      errors: {}
    };

    // Try Chrome AI
    try {
      window.AIService.preferredProvider = 'chrome';
      switch (action) {
        case 'summarize':
          results.chrome = await window.AIService.summarize(content);
          break;
        case 'translate':
          results.chrome = await window.AIService.translate(content, args[0] || 'es');
          break;
        case 'rewrite':
          results.chrome = await window.AIService.rewrite(content);
          break;
        case 'proofread':
          results.chrome = await window.AIService.rewrite(content, { tone: 'formal' });
          break;
      }
    } catch (err) {
      results.errors.chrome = err.message;
    }

    // Try Gemini
    try {
      window.AIService.preferredProvider = 'gemini';
      switch (action) {
        case 'summarize':
          results.gemini = await window.AIService.summarize(content);
          break;
        case 'translate':
          results.gemini = await window.AIService.translate(content, args[0] || 'es');
          break;
        case 'rewrite':
          results.gemini = await window.AIService.rewrite(content);
          break;
        case 'proofread':
          results.gemini = await window.AIService.rewrite(content, { tone: 'formal' });
          break;
      }
    } catch (err) {
      results.errors.gemini = err.message;
    }

    // Format comparison results
    return this.formatComparisonResults(results);
  }

  formatComparisonResults(results) {
    let html = '<div style="display:grid;gap:1rem;">';

    if (results.chrome) {
      html += `
        <div style="border:1px solid rgba(37,99,235,0.3);border-radius:8px;padding:1rem;background:rgba(37,99,235,0.05);">
          <div style="font-weight:600;color:#60a5fa;margin-bottom:0.5rem;display:flex;align-items:center;gap:0.5rem;">
            <span>🌐</span> Chrome AI Result
          </div>
          <div style="color:#E6E7E9;line-height:1.6;">${this.escapeHtml(results.chrome)}</div>
        </div>
      `;
    } else if (results.errors.chrome) {
      html += `
        <div style="border:1px solid rgba(239,68,68,0.3);border-radius:8px;padding:1rem;background:rgba(239,68,68,0.05);">
          <div style="font-weight:600;color:#ef4444;margin-bottom:0.5rem;">🌐 Chrome AI</div>
          <div style="color:#9CA3AF;font-size:0.875rem;">${this.escapeHtml(results.errors.chrome)}</div>
        </div>
      `;
    }

    if (results.gemini) {
      html += `
        <div style="border:1px solid rgba(16,185,129,0.3);border-radius:8px;padding:1rem;background:rgba(16,185,129,0.05);">
          <div style="font-weight:600;color:#10b981;margin-bottom:0.5rem;display:flex;align-items:center;gap:0.5rem;">
            <span>🤖</span> Gemini API Result
          </div>
          <div style="color:#E6E7E9;line-height:1.6;">${this.escapeHtml(results.gemini)}</div>
        </div>
      `;
    } else if (results.errors.gemini) {
      html += `
        <div style="border:1px solid rgba(239,68,68,0.3);border-radius:8px;padding:1rem;background:rgba(239,68,68,0.05);">
          <div style="font-weight:600;color:#ef4444;margin-bottom:0.5rem;">🤖 Gemini API</div>
          <div style="color:#9CA3AF;font-size:0.875rem;">${this.escapeHtml(results.errors.gemini)}</div>
        </div>
      `;
    }

    html += '</div>';
    return html;
  }

  mockAI(action, content) {
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        if (Math.random() > 0.1) {
          resolve(`[Mock ${action}] Result for: ${content.substring(0, 50)}...`);
        } else {
          reject(new Error('AI service unavailable'));
        }
      }, 1500);
    });
  }

  showModal(modal) {
    modal.style.display = 'flex';
  }

  hideModal(modal) {
    modal.style.display = 'none';
  }

  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icons = {
      success: '✓',
      error: '✕',
      info: 'ℹ'
    };

    toast.innerHTML = `
      <span class="toast-icon">${icons[type] || icons.info}</span>
      <span class="toast-message">${this.escapeHtml(message)}</span>
    `;

    container.appendChild(toast);

    setTimeout(() => {
      toast.style.animation = 'fadeIn 0.3s ease-out reverse';
      setTimeout(() => container.removeChild(toast), 300);
    }, 3000);
  }
}

// Wallet Manager
class WalletManager {
  constructor(state, ui) {
    this.state = state;
    this.ui = ui;
    this.blockchainService = null;
  }

  async initialize() {
    // Try to restore previously connected wallet
    chrome.storage.local.get(['odlagnaWallet'], async (res) => {
      if (res.odlagnaWallet) {
        this.state.setWalletAddress(res.odlagnaWallet);
        this.ui.updateWalletUI({ address: res.odlagnaWallet });
        
        // Try to reconnect blockchain service
        if (window.ethereum) {
          try {
            await this.initBlockchainService();
          } catch (err) {
            console.warn('Could not reconnect blockchain service:', err);
          }
        }
      }
    });

    // Listen for account changes
    if (window.ethereum) {
      window.ethereum.on('accountsChanged', (accounts) => {
        if (accounts && accounts.length > 0) {
          this.state.setWalletAddress(accounts[0]);
          chrome.storage.local.set({ odlagnaWallet: accounts[0] });
          this.ui.updateWalletUI({ address: accounts[0] });
          this.ui.showToast('Wallet account changed', 'info');
        } else {
          this.disconnect();
        }
      });

      window.ethereum.on('chainChanged', () => {
        this.ui.showToast('Network changed - please reconnect', 'info');
        this.disconnect();
      });
    }
  }

  async connect() {
    console.log('[WalletManager] connect() start');
    this.ui.updateWalletUI({ loading: true });

    try {
      // In Manifest V3, window.ethereum is not available in popup
      // Always use content script communication
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (!tab || !tab.id) {
        console.warn('[WalletManager] No active tab found');
        this.ui.updateWalletUI({ error: 'Open any webpage first' });
        this.ui.showToast('Please open a webpage to connect wallet', 'info');
        return false;
      }

      // Check if it's a chrome:// or extension page
      if (tab.url && (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://'))) {
        this.ui.updateWalletUI({ error: 'Cannot connect on this page' });
        this.ui.showToast('Please open a regular webpage (not chrome:// pages)', 'info');
        return false;
      }

      console.log('[WalletManager] Attempting to connect on tab:', tab.id);
      
      try {
        // Try to inject content script first (in case page was already open)
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ['content.js']
          });
          console.log('[WalletManager] Content script injected');
          await new Promise(resolve => setTimeout(resolve, 100));
        } catch (injectErr) {
          console.log('[WalletManager] Script injection skipped:', injectErr.message);
        }

        // Try to send message to content script
        const response = await chrome.tabs.sendMessage(tab.id, { 
          action: 'connectWallet' 
        });
        
        console.log('[WalletManager] Response from content script:', response);
        
        if (response && response.success && response.address) {
          const address = response.address;
          this.state.setWalletAddress(address);
          await chrome.storage.local.set({ odlagnaWallet: address });
          this.ui.updateWalletUI({ address });
          this.ui.showToast('Wallet connected successfully', 'success');
          
          // Try to initialize blockchain service for future operations
          try {
            await this.initBlockchainService();
          } catch (initErr) {
            console.warn('[WalletManager] Could not init blockchain service:', initErr);
          }
          
          return true;
        } else if (response && response.error) {
          this.ui.updateWalletUI({ error: response.error });
          return false;
        } else {
          this.ui.updateWalletUI({ error: 'Connection failed' });
          return false;
        }
      } catch (msgErr) {
        // Content script not loaded, try to inject it
        if (msgErr.message && msgErr.message.includes('receiving end')) {
          console.log('[WalletManager] Content script not loaded, injecting...');
          
          try {
            // Inject content script
            await chrome.scripting.executeScript({
              target: { tabId: tab.id },
              files: ['content.js']
            });
            
            // Wait a bit for script to initialize
            await new Promise(resolve => setTimeout(resolve, 500));
            
            // Try again
            const response = await chrome.tabs.sendMessage(tab.id, { 
              action: 'connectWallet' 
            });
            
            if (response && response.success && response.address) {
              const address = response.address;
              this.state.setWalletAddress(address);
              await chrome.storage.local.set({ odlagnaWallet: address });
              await this.initBlockchainService(); // Initialize blockchain service
              this.ui.updateWalletUI({ address });
              this.ui.showToast('Wallet connected successfully', 'success');
              return true;
            } else if (response && response.error) {
              this.ui.updateWalletUI({ error: response.error });
              return false;
            }
          } catch (injectErr) {
            console.error('[WalletManager] Failed to inject content script:', injectErr);
            this.ui.updateWalletUI({ error: 'Please refresh the page' });
            this.ui.showToast('Please refresh the page and try again', 'info');
            return false;
          }
        }
        throw msgErr;
      }
    } catch (err) {
      console.error('[WalletManager] Connection error:', err);
      
      // Handle specific error cases
      if (err.message && err.message.includes('receiving end')) {
        this.ui.updateWalletUI({ error: 'Please refresh the page' });
        this.ui.showToast('Please refresh the webpage and try again', 'info');
      } else if (err.code === 4001) {
        this.ui.updateWalletUI({ error: 'Connection rejected' });
      } else {
        this.ui.updateWalletUI({ error: err.message || 'Connection failed' });
      }
      
      return false;
    }
  }

  async initBlockchainService() {
    console.log('[WalletManager] initBlockchainService() start');
    
    // Check if we're in a context where window.ethereum is available
    if (typeof window.ethereum !== 'undefined') {
      try {
        // Try to initialize BlockchainService directly
        if (window.BlockchainService) {
          this.blockchainService = new window.BlockchainService();
          await this.blockchainService.initialize();
          this.state.blockchainService = this.blockchainService;
          console.log('[WalletManager] BlockchainService initialized directly');
          return true;
        }
      } catch (err) {
        console.warn('[WalletManager] Direct BlockchainService init failed:', err);
      }
    }
    
    // Fallback: Use content script messaging for blockchain operations
    console.log('[WalletManager] Using content script proxy for blockchain operations');
    
    // Create a proxy object that mimics BlockchainService interface
    // but uses content script messaging
    this.blockchainService = {
      available: true,
      useContentScript: true,
      
      // Proxy method to get seeds from blockchain via content script
      async getSeeds(start, end) {
        console.log('[BlockchainProxy] getSeeds called:', start, end);
        
        try {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (!tab?.id) {
            throw new Error('No active tab found. Please open a webpage to sync blockchain seeds.');
          }
          
          // Check if it's a restricted page
          if (tab.url && (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://'))) {
            throw new Error('Cannot access blockchain on this page. Please open a regular webpage.');
          }
          
          const response = await chrome.tabs.sendMessage(tab.id, {
            action: 'getBlockchainSeeds',
            params: { start, end }
          });
          
          if (!response) {
            throw new Error('No response from content script. Please refresh the page and try again.');
          }
          
          if (!response.success) {
            throw new Error(response.error || 'Failed to get blockchain seeds');
          }
          
          return response.seeds || [];
        } catch (err) {
          console.error('[BlockchainProxy] getSeeds error:', err);
          throw err;
        }
      },
      
      // Proxy method to add seed to blockchain via content script
      async addSeed(url, title, tag = '', ipfsHash = '', isPrivate = false) {
        console.log('[BlockchainProxy] addSeed called');
        
        try {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (!tab?.id) {
            throw new Error('No active tab found');
          }
          
          if (tab.url && (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://'))) {
            throw new Error('Cannot access blockchain on this page');
          }
          
          const response = await chrome.tabs.sendMessage(tab.id, {
            action: 'addBlockchainSeed',
            params: { url, title, tag, ipfsHash, isPrivate }
          });
          
          if (!response || !response.success) {
            throw new Error(response?.error || 'Failed to add seed to blockchain');
          }
          
          return true;
        } catch (err) {
          console.error('[BlockchainProxy] addSeed error:', err);
          throw err;
        }
      },
      
      // Check if blockchain service is available
      async isConnected() {
        try {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (!tab?.id) return false;
          
          if (tab.url && (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://'))) {
            return false;
          }
          
          const response = await chrome.tabs.sendMessage(tab.id, {
            action: 'checkBlockchainConnection'
          });
          
          return response?.success && response?.connected;
        } catch (err) {
          console.warn('[BlockchainProxy] isConnected check failed:', err);
          return false;
        }
      }
    };
    
    this.state.blockchainService = this.blockchainService;
    console.log('[WalletManager] Blockchain proxy initialized');
    return true;
  }

  async syncBlockchainSeeds() {
    console.log('[WalletManager] syncBlockchainSeeds() start');
    
    // Defensive checks
    if (!this.state.blockchainService) {
      console.warn('[WalletManager] Blockchain service not initialized');
      this.ui.showToast('Blockchain service not available. Please connect wallet first.', 'error');
      return;
    }
    
    if (!this.state.walletAddress) {
      console.warn('[WalletManager] Wallet not connected');
      this.ui.showToast('Please connect your wallet first', 'error');
      return;
    }

    try {
      console.log('[WalletManager] Fetching blockchain seeds...');
      this.ui.showToast('Syncing blockchain seeds...', 'info');
      
      // Use the proxy's getSeeds method which handles content script messaging
      const seeds = await this.blockchainService.getSeeds(0, 50);
      
      console.log('[WalletManager] Found', seeds.length, 'blockchain seeds');
      
      if (seeds.length > 0) {
        // Mark seeds as on-chain and convert timestamp
        const chainSeeds = seeds.map(seed => ({
          ...seed,
          onChain: true,
          // Convert blockchain timestamp (seconds) to JS timestamp (milliseconds)
          timestamp: parseInt(seed.timestamp) * 1000
        }));

        // Merge with local seeds (remove duplicates)
        const localSeeds = this.state.seeds.filter(s => !s.onChain);
        this.state.setSeeds([...localSeeds, ...chainSeeds]);
        
        this.ui.updateStats();
        this.ui.renderSeeds();
        this.ui.showToast(`Synced ${seeds.length} seeds from blockchain`, 'success');
      } else {
        this.ui.showToast('No blockchain seeds found', 'info');
      }
    } catch (err) {
      console.error('[WalletManager] Error syncing blockchain seeds:', err);
      
      // Show user-friendly error message
      let errorMessage = 'Failed to sync blockchain seeds';
      
      if (err.message.includes('No active tab')) {
        errorMessage = 'Please open a webpage to sync blockchain seeds';
      } else if (err.message.includes('chrome://')) {
        errorMessage = 'Cannot sync on this page. Please open a regular webpage.';
      } else if (err.message.includes('refresh')) {
        errorMessage = 'Please refresh the page and try again';
      } else if (err.message) {
        errorMessage = err.message;
      }
      
      this.ui.showToast(errorMessage, 'error');
    }
  }

  disconnect() {
    this.state.setWalletAddress(null);
    this.blockchainService = null;
    this.state.blockchainService = null;
    chrome.storage.local.remove('odlagnaWallet');
    this.ui.updateWalletUI({ address: null });
  }

  showMetaMaskModal() {
    const modal = document.getElementById('metamask-modal');
    if (modal) {
      modal.style.display = 'flex';
    }
  }
}

// Main App
class App {
  constructor() {
    this.state = new AppState();
    this.ui = new UIManager(this.state);
    this.wallet = new WalletManager(this.state, this.ui);
  }

  async init() {
    console.log('[App] Initializing');
    
    // Initialize theme
    if (window.ThemeManager) {
      await window.ThemeManager.init();
    }

    // Initialize settings
    if (window.SettingsPanel) {
      await window.SettingsPanel.init();
    }

    // Initialize analytics
    if (window.Analytics) {
      await window.Analytics.loadEvents();
    }
    
    // Load seeds
    await this.loadSeeds();
    
    // Initialize wallet
    await this.wallet.initialize();
    
    // Initialize chat service
    await this.initChatService();
    
    // Initialize recommendation engine
    await this.initRecommendationEngine();
    
    // Initialize sync status
    await this.initSyncStatus();
    
    // Setup event listeners
    this.setupEventListeners();
    
    // Listen for seed processing updates from background
    this.setupProcessingListener();
    
    // Show onboarding if needed
    this.checkOnboarding();
    
    // Track app open
    if (window.Analytics) {
      window.Analytics.track('app_opened');
    }
    
    console.log('[App] Initialization complete');
  }

  setupProcessingListener() {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg.type === 'SEED_PROCESSING_UPDATE') {
        this.handleProcessingUpdate(msg);
      }
    });
  }

  handleProcessingUpdate(msg) {
    const { seedId, status, step, seed } = msg;
    
    console.log('[App] Processing update:', seedId, step, status);
    
    // Update seed in state
    if (status === 'complete' && seed) {
      // Replace seed with enhanced version
      const index = this.state.seeds.findIndex(s => s.id === seedId);
      if (index !== -1) {
        this.state.seeds[index] = seed;
        this.state.applyFilters();
        this.ui.renderSeeds();
        this.ui.updateStats();
      }
    } else if (step) {
      // Update processing status for specific step
      const seedToUpdate = this.state.seeds.find(s => s.id === seedId);
      if (seedToUpdate) {
        if (!seedToUpdate.processing) {
          seedToUpdate.processing = {};
        }
        seedToUpdate.processing[step] = status;
        this.ui.renderSeeds();
      }
    }
  }

  async initRecommendationEngine() {
    try {
      if (window.RecommendationEngine) {
        await window.RecommendationEngine.init();
        console.log('[App] Recommendation engine initialized');
      }
    } catch (err) {
      console.error('[App] Failed to initialize recommendation engine:', err);
    }
  }

  async initSyncStatus() {
    try {
      // Initialize offline sync service
      if (window.OfflineSyncService && window.DatabaseManager) {
        const blockchainService = this.state.blockchainService;
        const ipfsService = window.IPFSService;
        
        await window.OfflineSyncService.initialize(
          window.DatabaseManager,
          blockchainService,
          ipfsService
        );
        
        console.log('[App] Offline sync service initialized');
        
        // Load and display initial sync status
        await this.updateSyncStatus();
        
        // Listen for sync status updates
        chrome.runtime.onMessage.addListener((msg) => {
          if (msg.type === 'SYNC_STATUS_UPDATE') {
            this.updateSyncStatusUI(msg.status);
          }
        });
        
        // Setup retry button
        const retryBtn = document.getElementById('retry-sync-btn');
        if (retryBtn) {
          retryBtn.addEventListener('click', async () => {
            await this.retrySyncFailures();
          });
        }
      }
    } catch (err) {
      console.error('[App] Failed to initialize sync status:', err);
    }
  }

  async updateSyncStatus() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_SYNC_STATUS' });
      if (response && response.success) {
        this.updateSyncStatusUI(response.status);
      }
    } catch (err) {
      console.error('[App] Failed to get sync status:', err);
    }
  }

  updateSyncStatusUI(status) {
    const statusBar = document.getElementById('sync-status-bar');
    const statusIcon = document.getElementById('sync-status-icon');
    const statusText = document.getElementById('sync-status-text');
    const queueCount = document.getElementById('sync-queue-count');
    const retryBtn = document.getElementById('retry-sync-btn');

    if (!statusBar) return;

    // Show/hide status bar based on queue size or offline status
    if (status.queueSize > 0 || !status.online || status.failedItems > 0) {
      statusBar.style.display = 'flex';
    } else {
      statusBar.style.display = 'none';
      return;
    }

    // Update status based on state
    statusBar.className = 'sync-status-bar';
    
    if (!status.online) {
      statusBar.classList.add('offline');
      statusIcon.textContent = '📡';
      statusIcon.className = 'sync-status-icon offline';
      statusText.textContent = 'Offline - Changes will sync when online';
      queueCount.textContent = status.queueSize > 0 ? `${status.queueSize} pending` : '';
    } else if (status.processing) {
      statusIcon.textContent = '🔄';
      statusIcon.className = 'sync-status-icon';
      statusText.textContent = 'Syncing to blockchain...';
      queueCount.textContent = status.queueSize > 0 ? `${status.queueSize} remaining` : '';
    } else if (status.failedItems > 0) {
      statusBar.classList.add('offline');
      statusIcon.textContent = '⚠️';
      statusIcon.className = 'sync-status-icon offline';
      statusText.textContent = `${status.failedItems} sync failures`;
      queueCount.textContent = '';
      if (retryBtn) retryBtn.style.display = 'block';
    } else if (status.queueSize > 0) {
      statusIcon.textContent = '⏳';
      statusIcon.className = 'sync-status-icon';
      statusText.textContent = 'Waiting to sync...';
      queueCount.textContent = `${status.queueSize} pending`;
    } else {
      statusBar.classList.add('synced');
      statusIcon.textContent = '✓';
      statusIcon.className = 'sync-status-icon synced';
      statusText.textContent = 'All synced';
      queueCount.textContent = '';
      
      // Hide after 3 seconds
      setTimeout(() => {
        statusBar.style.display = 'none';
      }, 3000);
    }

    // Hide retry button if no failures
    if (retryBtn && status.failedItems === 0) {
      retryBtn.style.display = 'none';
    }
  }

  async retrySyncFailures() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'RETRY_FAILED_SYNCS' });
      if (response && response.success) {
        console.log('[App] Retrying failed syncs');
        await this.updateSyncStatus();
      }
    } catch (err) {
      console.error('[App] Failed to retry syncs:', err);
    }
  }

  async initChatService() {
    try {
      if (window.ChatService) {
        await window.ChatService.init();
        console.log('[App] Chat service initialized');
        
        // Load and render chat history
        this.renderChatHistory();
      }
    } catch (err) {
      console.error('[App] Failed to initialize chat service:', err);
    }
  }

  renderChatHistory() {
    const chatMessages = document.getElementById('chat-messages');
    if (!chatMessages) return;

    if (!window.ChatService) {
      console.warn('[App] ChatService not available');
      return;
    }

    const history = window.ChatService.getChatHistory();
    
    // Clear existing messages except welcome
    const welcome = chatMessages.querySelector('.chat-welcome');
    chatMessages.innerHTML = '';
    
    if (history.length === 0) {
      // Show welcome message if no history
      if (welcome) {
        chatMessages.appendChild(welcome);
      }
      return;
    }

    // Render each message
    history.forEach(msg => {
      this.appendChatMessage(msg);
    });

    // Scroll to bottom
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  appendChatMessage(message) {
    const chatMessages = document.getElementById('chat-messages');
    if (!chatMessages) return;

    // Remove welcome message if present
    const welcome = chatMessages.querySelector('.chat-welcome');
    if (welcome) {
      welcome.remove();
    }

    const messageEl = document.createElement('div');
    messageEl.className = `chat-message ${message.role}`;
    
    const avatar = message.role === 'user' ? '👤' : '🤖';
    const time = new Date(message.timestamp).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });

    let citationsHtml = '';
    if (message.citations && message.citations.length > 0) {
      citationsHtml = `
        <div class="chat-citations">
          <div class="chat-citations-title">Sources</div>
          ${message.citations.map(citation => {
            const seed = this.state.seeds.find(s => (s.id || s.url) === citation.seedId);
            const previewHtml = seed ? this.generateCitationPreview(seed) : '';
            return `
              <div class="chat-citation" data-seed-id="${citation.seedId}">
                <span class="chat-citation-icon">🔗</span>
                <span class="chat-citation-text">${this.ui.escapeHtml(citation.title)}</span>
                <span class="chat-citation-score">${Math.round(citation.relevance * 100)}%</span>
                <div class="citation-feedback">
                  <button class="citation-feedback-btn" data-action="helpful" title="Helpful">👍</button>
                  <button class="citation-feedback-btn" data-action="not-helpful" title="Not helpful">👎</button>
                </div>
                ${previewHtml}
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    messageEl.innerHTML = `
      <div class="chat-message-avatar">${avatar}</div>
      <div class="chat-message-content">
        <div class="chat-message-bubble">
          <p class="chat-message-text">${this.ui.escapeHtml(message.content)}</p>
          ${citationsHtml}
        </div>
        <div class="chat-message-time">${time}</div>
      </div>
    `;

    chatMessages.appendChild(messageEl);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  generateCitationPreview(seed) {
    const summary = seed.content?.summary || seed.content?.text?.substring(0, 150) || 'No preview available';
    const date = new Date(seed.timestamp).toLocaleDateString();
    const domain = seed.metadata?.domain || new URL(seed.url).hostname;
    
    return `
      <div class="citation-preview">
        <div class="citation-preview-title">${this.ui.escapeHtml(seed.title)}</div>
        <div class="citation-preview-url">${this.ui.escapeHtml(seed.url)}</div>
        <div class="citation-preview-summary">${this.ui.escapeHtml(summary)}</div>
        <div class="citation-preview-meta">
          <span>📅 ${date}</span>
          <span>🌐 ${this.ui.escapeHtml(domain)}</span>
        </div>
      </div>
    `;
  }

  async sendChatMessage() {
    const chatInput = document.getElementById('chat-input');
    const chatSendBtn = document.getElementById('chat-send-btn');
    const chatLoading = document.getElementById('chat-loading');

    if (!chatInput || !window.ChatService) return;

    const message = chatInput.value.trim();
    if (!message) return;

    // Clear input
    chatInput.value = '';

    // Disable input while processing
    chatInput.disabled = true;
    chatSendBtn.disabled = true;

    // Show user message immediately
    const userMessage = {
      id: `temp_${Date.now()}`,
      role: 'user',
      content: message,
      timestamp: Date.now()
    };
    this.appendChatMessage(userMessage);

    // Show loading indicator
    if (chatLoading) {
      chatLoading.style.display = 'flex';
    }

    try {
      // Send message to chat service
      const response = await window.ChatService.sendMessage(message);

      // Hide loading
      if (chatLoading) {
        chatLoading.style.display = 'none';
      }

      // Show assistant response
      const assistantMessage = {
        id: `temp_${Date.now()}`,
        role: 'assistant',
        content: response.message,
        timestamp: Date.now(),
        citations: response.citations
      };
      this.appendChatMessage(assistantMessage);

      // Track analytics
      if (window.Analytics) {
        window.Analytics.track('chat_message_sent', {
          messageLength: message.length,
          citationsCount: response.citations?.length || 0
        });
      }
    } catch (err) {
      console.error('[App] Error sending chat message:', err);
      
      // Hide loading
      if (chatLoading) {
        chatLoading.style.display = 'none';
      }

      // Show error message
      const errorMessage = {
        id: `temp_${Date.now()}`,
        role: 'assistant',
        content: `Sorry, I encountered an error: ${err.message}. Please make sure you have configured an AI provider in Settings.`,
        timestamp: Date.now()
      };
      this.appendChatMessage(errorMessage);

      this.ui.showToast('Failed to send message', 'error');
    } finally {
      // Re-enable input
      chatInput.disabled = false;
      chatSendBtn.disabled = false;
      chatInput.focus();
    }
  }

  switchTab(tabName) {
    // Update tab buttons
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.remove('active');
      if (btn.dataset.tab === tabName) {
        btn.classList.add('active');
      }
    });

    // Update tab content
    document.querySelectorAll('.tab-content').forEach(content => {
      content.classList.remove('active');
    });

    const activeTab = document.getElementById(`${tabName}-tab`);
    if (activeTab) {
      activeTab.classList.add('active');
    }

    // Load discover tab content when switched to
    if (tabName === 'discover') {
      this.loadDiscoverTab();
    }

    // Track analytics
    if (window.Analytics) {
      window.Analytics.track('tab_switched', { tab: tabName });
    }
  }

  async loadDiscoverTab() {
    if (!window.RecommendationEngine) {
      console.warn('[App] RecommendationEngine not available');
      return;
    }

    try {
      // Load proactive recommendations
      await this.loadProactiveRecommendations();

      // Load search suggestions
      await this.loadSearchSuggestions();

      // Load browsing patterns
      await this.loadBrowsingPatterns();
    } catch (err) {
      console.error('[App] Error loading discover tab:', err);
    }
  }

  async loadProactiveRecommendations() {
    const container = document.getElementById('proactive-recommendations');
    if (!container) return;

    try {
      const recommendations = await window.RecommendationEngine.getProactiveRecommendations();

      if (recommendations.length === 0) {
        container.innerHTML = `
          <div class="discover-empty">
            <div class="discover-empty-icon">🌱</div>
            <div class="discover-empty-text">No recommendations yet</div>
            <div class="discover-empty-subtext">Keep browsing to build your memory</div>
          </div>
        `;
        return;
      }

      let html = '';
      recommendations.forEach(rec => {
        html += `
          <div class="recommendation-card" data-recommendation='${JSON.stringify(rec).replace(/'/g, "&apos;")}'>
            <div class="recommendation-card-header">
              <div class="recommendation-card-title">${this.ui.escapeHtml(rec.title)}</div>
              <div class="recommendation-card-type">${rec.type}</div>
            </div>
            <div class="recommendation-card-description">${this.ui.escapeHtml(rec.description)}</div>
            <div class="recommendation-card-action">
              ${rec.action} →
            </div>
          </div>
        `;
      });

      container.innerHTML = html;

      // Add click handlers
      document.querySelectorAll('.recommendation-card').forEach(card => {
        card.addEventListener('click', async () => {
          const rec = JSON.parse(card.dataset.recommendation);
          await this.handleProactiveRecommendation(rec);
        });
      });
    } catch (err) {
      console.error('[App] Error loading proactive recommendations:', err);
      container.innerHTML = `
        <div class="discover-empty">
          <div class="discover-empty-text">Unable to load recommendations</div>
        </div>
      `;
    }
  }

  async handleProactiveRecommendation(recommendation) {
    // Switch to seeds tab and show related seeds
    this.switchTab('seeds');

    // Filter seeds based on recommendation
    if (recommendation.seeds && recommendation.seeds.length > 0) {
      // Get the actual seed objects
      const relatedSeeds = this.state.seeds.filter(seed => {
        const seedId = seed.id || seed.url;
        return recommendation.seeds.includes(seedId);
      });

      if (relatedSeeds.length > 0) {
        this.state.filteredSeeds = relatedSeeds;
        this.ui.renderSeeds();
      }
    }

    // Track analytics
    if (window.Analytics) {
      window.Analytics.track('proactive_recommendation_clicked', {
        type: recommendation.type,
        title: recommendation.title
      });
    }
  }

  async loadSearchSuggestions() {
    const container = document.getElementById('search-suggestions');
    if (!container) return;

    try {
      const suggestions = await window.RecommendationEngine.generateSearchSuggestions();

      if (suggestions.length === 0) {
        container.innerHTML = `
          <div class="discover-empty-text" style="text-align: center; padding: 1rem;">
            No suggestions available
          </div>
        `;
        return;
      }

      let html = '';
      suggestions.forEach(suggestion => {
        html += `
          <div class="search-suggestion-item" data-query="${this.ui.escapeHtml(suggestion)}">
            <span class="search-suggestion-icon">🔍</span>
            <span class="search-suggestion-text">${this.ui.escapeHtml(suggestion)}</span>
          </div>
        `;
      });

      container.innerHTML = html;

      // Add click handlers
      document.querySelectorAll('.search-suggestion-item').forEach(item => {
        item.addEventListener('click', () => {
          const query = item.dataset.query;
          
          // Switch to chat tab and populate query
          this.switchTab('chat');
          const chatInput = document.getElementById('chat-input');
          if (chatInput) {
            chatInput.value = query;
            chatInput.focus();
          }

          // Track analytics
          if (window.Analytics) {
            window.Analytics.track('search_suggestion_clicked', { query });
          }
        });
      });
    } catch (err) {
      console.error('[App] Error loading search suggestions:', err);
      container.innerHTML = `
        <div class="discover-empty-text" style="text-align: center; padding: 1rem;">
          Unable to load suggestions
        </div>
      `;
    }
  }

  async loadBrowsingPatterns() {
    const container = document.getElementById('browsing-patterns');
    if (!container) return;

    try {
      const patterns = await window.RecommendationEngine.identifyPatterns();

      if (patterns.length === 0) {
        container.innerHTML = `
          <div class="discover-empty-text" style="text-align: center; padding: 1rem;">
            No patterns detected yet
          </div>
        `;
        return;
      }

      let html = '';
      patterns.slice(0, 5).forEach(pattern => {
        html += `
          <div class="pattern-item">
            <div class="pattern-info">
              <div class="pattern-type">${pattern.type}</div>
              <div class="pattern-description">${this.ui.escapeHtml(pattern.description)}</div>
            </div>
            <div class="pattern-frequency">${pattern.frequency}</div>
          </div>
        `;
      });

      container.innerHTML = html;
    } catch (err) {
      console.error('[App] Error loading browsing patterns:', err);
      container.innerHTML = `
        <div class="discover-empty-text" style="text-align: center; padding: 1rem;">
          Unable to load patterns
        </div>
      `;
    }
  }

  openSeed(seedId) {
    // Find seed in state
    const seed = this.state.seeds.find(s => {
      const id = s.id || s.url || '';
      return id === seedId;
    });

    if (seed && seed.url) {
      // Open in new tab
      chrome.tabs.create({ url: seed.url });
      
      // Track analytics
      if (window.Analytics) {
        window.Analytics.track('seed_opened_from_chat', { seedId });
      }
    }
  }

  handleCitationFeedback(seedId, action) {
    // Track feedback in analytics
    if (window.Analytics) {
      window.Analytics.track('citation_feedback', {
        seedId,
        helpful: action === 'helpful'
      });
    }

    // Store feedback in local storage for future improvements
    chrome.storage.local.get(['citationFeedback'], (result) => {
      const feedback = result.citationFeedback || {};
      
      if (!feedback[seedId]) {
        feedback[seedId] = { helpful: 0, notHelpful: 0 };
      }
      
      if (action === 'helpful') {
        feedback[seedId].helpful++;
      } else {
        feedback[seedId].notHelpful++;
      }
      
      chrome.storage.local.set({ citationFeedback: feedback });
    });

    // Show toast
    const message = action === 'helpful' ? 'Thanks for the feedback!' : 'Feedback recorded';
    this.ui.showToast(message, 'success');
  }

  async loadSeeds() {
    chrome.storage.local.get(['odlagnaSeeds'], (result) => {
      const seeds = result.odlagnaSeeds || [];
      this.state.setSeeds(seeds);
      this.ui.updateStats();
      this.ui.renderSeeds();
    });
  }

  setupEventListeners() {
    // Tab navigation
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const tab = e.currentTarget.dataset.tab;
        this.switchTab(tab);
      });
    });

    // Chat input
    const chatInput = document.getElementById('chat-input');
    const chatSendBtn = document.getElementById('chat-send-btn');

    if (chatInput && chatSendBtn) {
      chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.sendChatMessage();
        }
      });

      chatSendBtn.addEventListener('click', () => {
        this.sendChatMessage();
      });
    }

    // Suggestion chips
    document.addEventListener('click', (e) => {
      if (e.target.classList.contains('suggestion-chip')) {
        const query = e.target.dataset.query;
        if (query && chatInput) {
          chatInput.value = query;
          this.sendChatMessage();
        }
      }
    });

    // Citation clicks and feedback
    document.addEventListener('click', (e) => {
      // Handle feedback buttons
      const feedbackBtn = e.target.closest('.citation-feedback-btn');
      if (feedbackBtn) {
        e.stopPropagation();
        const action = feedbackBtn.dataset.action;
        const citation = feedbackBtn.closest('.chat-citation');
        const seedId = citation?.dataset.seedId;
        
        if (seedId) {
          this.handleCitationFeedback(seedId, action);
          
          // Visual feedback
          const allBtns = citation.querySelectorAll('.citation-feedback-btn');
          allBtns.forEach(btn => btn.classList.remove('helpful', 'not-helpful'));
          feedbackBtn.classList.add(action === 'helpful' ? 'helpful' : 'not-helpful');
        }
        return;
      }

      // Handle citation clicks (open seed)
      const citation = e.target.closest('.chat-citation');
      if (citation) {
        const seedId = citation.dataset.seedId;
        if (seedId) {
          this.openSeed(seedId);
        }
      }
    });

    // Search (with debouncing for semantic search)
    let searchTimeout;
    this.ui.elements.searchInput.addEventListener('input', (e) => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(async () => {
        await this.state.setSearchQuery(e.target.value);
        this.ui.renderSeeds();
      }, 300); // Debounce for 300ms
    });

    // Filters
    this.ui.elements.filterChips.forEach(chip => {
      chip.addEventListener('click', (e) => {
        this.ui.elements.filterChips.forEach(c => c.classList.remove('active'));
        e.target.classList.add('active');
        this.state.setFilter(e.target.dataset.filter);
        this.ui.renderSeeds();
      });
    });

    // Wallet
    this.ui.elements.connectBtn.addEventListener('click', () => {
      this.wallet.connect();
    });

    // Settings
    document.getElementById('settings-btn').addEventListener('click', () => {
      if (window.SettingsPanel) {
        window.SettingsPanel.showPanel();
      } else {
        chrome.runtime.openOptionsPage();
      }
    });

    // Blockchain Settings
    document.getElementById('blockchain-settings-btn').addEventListener('click', () => {
      if (window.SettingsPanel) {
        window.SettingsPanel.showBlockchainSettings();
      } else {
        console.error('SettingsPanel not available');
      }
    });

    // Quick actions
    document.getElementById('export-seeds').addEventListener('click', () => {
      this.showExportModal();
    });

    document.getElementById('import-seeds')?.addEventListener('click', () => {
      this.showImportModal();
    });

    document.getElementById('shortcuts-help')?.addEventListener('click', () => {
      if (window.KeyboardShortcuts && typeof showShortcutsHelp === 'function') {
        showShortcutsHelp();
      }
    });

    document.getElementById('sync-blockchain').addEventListener('click', async () => {
      console.log('[Sync] Wallet address:', this.wallet.state.walletAddress);
      console.log('[Sync] Blockchain service:', this.wallet.state.blockchainService);
      
      if (this.wallet.state.walletAddress && this.wallet.state.blockchainService) {
        await this.wallet.syncBlockchainSeeds();
      } else {
        console.log('[Sync] Missing - Address:', !!this.wallet.state.walletAddress, 'Service:', !!this.wallet.state.blockchainService);
        this.ui.showToast('Please connect wallet first', 'error');
      }
    });

    document.getElementById('clear-all').addEventListener('click', () => {
      if (confirm('Are you sure you want to clear all local seeds?')) {
        chrome.storage.local.set({ odlagnaSeeds: [] }, () => {
          this.state.setSeeds([]);
          this.ui.updateStats();
          this.ui.renderSeeds();
          this.ui.showToast('All seeds cleared', 'success');
        });
      }
    });

    // Modal controls
    document.getElementById('close-ai-modal').addEventListener('click', () => {
      this.ui.hideModal(this.ui.elements.aiModal);
    });

    document.getElementById('close-modal-btn').addEventListener('click', () => {
      this.ui.hideModal(this.ui.elements.aiModal);
    });

    document.getElementById('copy-result').addEventListener('click', () => {
      const text = this.ui.elements.aiResult.textContent;
      navigator.clipboard.writeText(text).then(() => {
        this.ui.showToast('Copied to clipboard', 'success');
      });
    });

    // Export/Import modal controls
    document.getElementById('close-export-import-modal')?.addEventListener('click', () => {
      document.getElementById('export-import-modal').style.display = 'none';
    });

    document.getElementById('cancel-export-import')?.addEventListener('click', () => {
      document.getElementById('export-import-modal').style.display = 'none';
    });

    document.getElementById('confirm-export')?.addEventListener('click', () => {
      this.performExport();
    });

    document.getElementById('confirm-import')?.addEventListener('click', () => {
      this.performImport();
    });

    // MetaMask modal
    const closeMetaMask = document.getElementById('close-metamask-tutorial');
    if (closeMetaMask) {
      closeMetaMask.addEventListener('click', () => {
        document.getElementById('metamask-modal').style.display = 'none';
      });
    }

    // Close modals on overlay click
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        e.target.closest('.modal').style.display = 'none';
      });
    });

    // Close recommendations
    const closeRecommendationsBtn = document.getElementById('close-recommendations');
    if (closeRecommendationsBtn) {
      closeRecommendationsBtn.addEventListener('click', () => {
        const recommendationsSection = document.getElementById('recommendations-section');
        if (recommendationsSection) {
          recommendationsSection.style.display = 'none';
        }
      });
    }

    // Advanced filters
    const advancedFiltersBtn = document.getElementById('advanced-filters-btn');
    const advancedFiltersPanel = document.getElementById('advanced-filters-panel');
    const closeFiltersBtn = document.getElementById('close-filters-btn');
    const applyFiltersBtn = document.getElementById('apply-filters-btn');
    const resetFiltersBtn = document.getElementById('reset-filters-btn');

    if (advancedFiltersBtn && advancedFiltersPanel) {
      advancedFiltersBtn.addEventListener('click', () => {
        const isVisible = advancedFiltersPanel.style.display !== 'none';
        advancedFiltersPanel.style.display = isVisible ? 'none' : 'block';
      });
    }

    if (closeFiltersBtn && advancedFiltersPanel) {
      closeFiltersBtn.addEventListener('click', () => {
        advancedFiltersPanel.style.display = 'none';
      });
    }

    if (applyFiltersBtn) {
      applyFiltersBtn.addEventListener('click', async () => {
        await this.applyAdvancedFilters();
      });
    }

    if (resetFiltersBtn) {
      resetFiltersBtn.addEventListener('click', () => {
        this.resetAdvancedFilters();
      });
    }
  }

  async applyAdvancedFilters() {
    // Get selected content types
    const contentTypeCheckboxes = document.querySelectorAll('.content-type-filter:checked');
    const selectedContentTypes = Array.from(contentTypeCheckboxes).map(cb => cb.value);

    // Get domain filter
    const domainFilter = document.getElementById('domain-filter').value.trim().toLowerCase();

    // Get date range
    const startDate = document.getElementById('filter-start-date').value;
    const endDate = document.getElementById('filter-end-date').value;

    // Apply filters to state
    let filtered = [...this.state.seeds];

    // Filter by content type
    if (selectedContentTypes.length > 0 && selectedContentTypes.length < 6) {
      filtered = filtered.filter(seed => {
        const contentType = seed.content?.contentType || 'other';
        return selectedContentTypes.includes(contentType);
      });
    }

    // Filter by domain
    if (domainFilter) {
      const domains = domainFilter.split(',').map(d => d.trim()).filter(d => d);
      if (domains.length > 0) {
        filtered = filtered.filter(seed => {
          const seedDomain = seed.metadata?.domain || new URL(seed.url).hostname;
          return domains.some(domain => seedDomain.includes(domain));
        });
      }
    }

    // Filter by date range
    if (startDate || endDate) {
      const start = startDate ? new Date(startDate).getTime() : 0;
      const end = endDate ? new Date(endDate).setHours(23, 59, 59, 999) : Date.now();
      
      filtered = filtered.filter(seed => {
        return seed.timestamp >= start && seed.timestamp <= end;
      });
    }

    // Update state and render
    this.state.filteredSeeds = filtered;
    this.ui.renderSeeds();

    // Close panel
    document.getElementById('advanced-filters-panel').style.display = 'none';

    // Show toast
    this.ui.showToast(`Filtered to ${filtered.length} seeds`, 'success');

    // Track analytics
    if (window.Analytics) {
      window.Analytics.track('advanced_filters_applied', {
        contentTypes: selectedContentTypes.length,
        hasDomain: !!domainFilter,
        hasDateRange: !!(startDate || endDate)
      });
    }
  }

  resetAdvancedFilters() {
    // Reset all checkboxes
    document.querySelectorAll('.content-type-filter').forEach(cb => {
      cb.checked = true;
    });

    // Clear domain filter
    document.getElementById('domain-filter').value = '';

    // Clear date range
    document.getElementById('filter-start-date').value = '';
    document.getElementById('filter-end-date').value = '';

    // Reapply filters (which will show all)
    this.state.applyFilters();
    this.ui.renderSeeds();

    // Show toast
    this.ui.showToast('Filters reset', 'info');
  }

  async showExportModal() {
    const modal = document.getElementById('export-import-modal');
    const title = document.getElementById('export-import-title');
    const exportOptions = document.getElementById('export-options');
    const importOptions = document.getElementById('import-options');
    const confirmExport = document.getElementById('confirm-export');
    const confirmImport = document.getElementById('confirm-import');

    // Show export mode
    title.textContent = 'Export Data';
    exportOptions.style.display = 'block';
    importOptions.style.display = 'none';
    confirmExport.style.display = 'block';
    confirmImport.style.display = 'none';
    modal.style.display = 'flex';

    // Load and display stats
    try {
      const stats = await window.ExportBackupService.getExportStats();
      document.getElementById('export-stats').innerHTML = `
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-value">${stats.totalSeeds}</div>
            <div class="stat-label">Total Seeds</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">${stats.totalScreenshots}</div>
            <div class="stat-label">Screenshots</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">${stats.totalEmbeddings}</div>
            <div class="stat-label">Embeddings</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">${stats.estimatedSize.total}</div>
            <div class="stat-label">Est. Size</div>
          </div>
        </div>
      `;
    } catch (error) {
      console.error('Failed to load export stats:', error);
    }
  }

  async showImportModal() {
    const modal = document.getElementById('export-import-modal');
    const title = document.getElementById('export-import-title');
    const exportOptions = document.getElementById('export-options');
    const importOptions = document.getElementById('import-options');
    const confirmExport = document.getElementById('confirm-export');
    const confirmImport = document.getElementById('confirm-import');
    const importResults = document.getElementById('import-results');

    // Show import mode
    title.textContent = 'Import Data';
    exportOptions.style.display = 'none';
    importOptions.style.display = 'block';
    confirmExport.style.display = 'none';
    confirmImport.style.display = 'block';
    importResults.style.display = 'none';
    modal.style.display = 'flex';

    // Reset file input
    document.getElementById('import-file').value = '';
  }

  async performExport() {
    const progressContainer = document.getElementById('export-progress');
    const progressFill = document.getElementById('export-progress-fill');
    const progressText = document.getElementById('export-progress-text');

    try {
      // Show progress
      progressContainer.style.display = 'block';
      progressText.textContent = 'Preparing export...';
      progressFill.style.width = '10%';

      // Gather export options
      const options = {
        startDate: document.getElementById('export-start-date').value || null,
        endDate: document.getElementById('export-end-date').value || null,
        domains: document.getElementById('export-domains').value
          ? document.getElementById('export-domains').value.split(',').map(d => d.trim())
          : null,
        contentTypes: Array.from(document.querySelectorAll('#export-options .checkbox-group input[type="checkbox"]:checked'))
          .map(cb => cb.value)
          .filter(v => v !== 'on'),
        includeScreenshots: document.getElementById('include-screenshots').checked,
        includeEmbeddings: document.getElementById('include-embeddings').checked,
        includeVectorIndex: document.getElementById('include-vector-index').checked,
        limit: document.getElementById('export-limit').value
          ? parseInt(document.getElementById('export-limit').value)
          : null
      };

      progressText.textContent = 'Collecting data...';
      progressFill.style.width = '30%';

      // Perform export
      const blob = await window.ExportBackupService.exportToZip(options);

      progressText.textContent = 'Creating ZIP file...';
      progressFill.style.width = '80%';

      // Download
      window.ExportBackupService.downloadZip(blob);

      progressText.textContent = 'Export complete!';
      progressFill.style.width = '100%';

      setTimeout(() => {
        document.getElementById('export-import-modal').style.display = 'none';
        progressContainer.style.display = 'none';
        progressFill.style.width = '0%';
        this.ui.showToast('Export completed successfully', 'success');
      }, 1000);

    } catch (error) {
      console.error('Export failed:', error);
      progressText.textContent = 'Export failed: ' + error.message;
      progressText.style.color = '#EF4444';
      this.ui.showToast('Export failed: ' + error.message, 'error');
    }
  }

  async performImport() {
    const fileInput = document.getElementById('import-file');
    const file = fileInput.files[0];

    if (!file) {
      this.ui.showToast('Please select a file to import', 'error');
      return;
    }

    const progressContainer = document.getElementById('import-progress');
    const progressFill = document.getElementById('import-progress-fill');
    const progressText = document.getElementById('import-progress-text');
    const importResults = document.getElementById('import-results');

    try {
      // Show progress
      progressContainer.style.display = 'block';
      importResults.style.display = 'none';
      progressText.textContent = 'Reading backup file...';
      progressFill.style.width = '10%';

      // Gather import options
      const options = {
        skipDuplicates: document.getElementById('skip-duplicates').checked,
        includeScreenshots: document.getElementById('import-screenshots').checked,
        includeEmbeddings: document.getElementById('import-embeddings').checked,
        includeVectorIndex: document.getElementById('import-vector-index').checked
      };

      progressText.textContent = 'Validating backup...';
      progressFill.style.width = '20%';

      // Perform import
      const results = await window.ExportBackupService.importFromZip(file, options);

      progressText.textContent = 'Import complete!';
      progressFill.style.width = '100%';

      // Show results
      setTimeout(() => {
        progressContainer.style.display = 'none';
        importResults.style.display = 'block';
        document.getElementById('result-imported').textContent = results.imported;
        document.getElementById('result-skipped').textContent = results.skipped;
        document.getElementById('result-screenshots').textContent = results.screenshots;
        document.getElementById('result-embeddings').textContent = results.embeddings;

        // Reload seeds
        this.loadSeeds();
        this.ui.showToast(`Import complete: ${results.imported} seeds imported`, 'success');
      }, 1000);

    } catch (error) {
      console.error('Import failed:', error);
      progressText.textContent = 'Import failed: ' + error.message;
      progressText.style.color = '#EF4444';
      this.ui.showToast('Import failed: ' + error.message, 'error');
    }
  }

  checkOnboarding() {
    const ONBOARDING_KEY = 'odlagnaOnboarding';
    chrome.storage.local.get([ONBOARDING_KEY], (res) => {
      if (!res[ONBOARDING_KEY]) {
        this.showOnboarding();
      }
    });
  }

  showOnboarding() {
    const overlay = document.createElement('div');
    overlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      background: rgba(0, 0, 0, 0.85);
      backdrop-filter: blur(10px);
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: center;
      animation: fadeIn 0.3s ease-out;
    `;

    overlay.innerHTML = `
      <div style="
        background: linear-gradient(145deg, #1a1d26, #14161d);
        border-radius: 24px;
        padding: 2.5rem;
        max-width: 480px;
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
        border: 1px solid rgba(255, 255, 255, 0.1);
        animation: modalSlideIn 0.3s ease-out;
      ">
        <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.5rem;">
          <span style="font-size:3rem;">👾</span>
          <h2 style="font-size:1.75rem;font-weight:700;margin:0;color:#E6E7E9;">Welcome to Od Lagna</h2>
        </div>
        <p style="color:#9CA3AF;line-height:1.6;margin-bottom:1.5rem;">
          Your smart browsing memory that automatically captures and organizes your web journey. 
          Use AI-powered tools to summarize, translate, and analyze your saved pages.
        </p>
        <div style="background:rgba(37,99,235,0.1);border:1px solid rgba(37,99,235,0.2);border-radius:12px;padding:1.25rem;margin-bottom:1.5rem;">
          <div style="color:#60a5fa;font-weight:600;margin-bottom:0.75rem;">✨ Features</div>
          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:0.5rem;font-size:0.875rem;color:#9CA3AF;">
            <div>✓ Auto-capture pages</div>
            <div>✓ AI summarization</div>
            <div>✓ Smart search</div>
            <div>✓ Blockchain sync</div>
          </div>
        </div>
        <div style="display:flex;gap:0.75rem;">
          <button id="onboarding-start" style="
            flex:1;
            padding:0.875rem;
            background:linear-gradient(145deg,#2563eb,#1d4ed8);
            color:white;
            border:none;
            border-radius:12px;
            font-weight:600;
            cursor:pointer;
            box-shadow:0 4px 12px rgba(37,99,235,0.3);
          ">Get Started</button>
          <button id="onboarding-settings" style="
            flex:1;
            padding:0.875rem;
            background:rgba(255,255,255,0.05);
            color:#E6E7E9;
            border:1px solid rgba(255,255,255,0.1);
            border-radius:12px;
            font-weight:600;
            cursor:pointer;
          ">Settings</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    document.getElementById('onboarding-start').addEventListener('click', () => {
      chrome.storage.local.set({ odlagnaOnboarding: true });
      document.body.removeChild(overlay);
    });

    document.getElementById('onboarding-settings').addEventListener('click', () => {
      chrome.storage.local.set({ odlagnaOnboarding: true });
      chrome.runtime.openOptionsPage();
      document.body.removeChild(overlay);
    });
  }
}

// Force popup size
document.documentElement.style.width = '700px';
document.documentElement.style.minWidth = '700px';
document.documentElement.style.maxWidth = '700px';
document.body.style.width = '700px';
document.body.style.minWidth = '700px';
document.body.style.maxWidth = '700px';

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  // Ensure size is set
  document.documentElement.style.width = '700px';
  document.body.style.width = '700px';
  
  window.app = new App();
  window.app.init();
});
