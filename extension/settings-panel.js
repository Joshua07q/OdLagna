// Settings Panel - In-popup settings

class SettingsPanel {
  constructor() {
    this.settings = {
      theme: 'dark',
      autoSync: false,
      notifications: true,
      analytics: true,
      aiProvider: 'auto', // auto, chrome, gemini, both
      exportFormat: 'json',
      maxSeeds: 1000,
      autoCapture: true
    };
  }

  async init() {
    await this.loadSettings();
  }

  async loadSettings() {
    const result = await chrome.storage.local.get(['odlagnaSettings']);
    if (result.odlagnaSettings) {
      this.settings = { ...this.settings, ...result.odlagnaSettings };
    }
  }

  async saveSettings() {
    await chrome.storage.local.set({ odlagnaSettings: this.settings });
  }

  async updateSetting(key, value) {
    this.settings[key] = value;
    await this.saveSettings();
  }

  getSetting(key) {
    return this.settings[key];
  }

  getAllSettings() {
    return { ...this.settings };
  }

  async showPanel() {
    // Load current Gemini API key
    const result = await chrome.storage.local.get(['geminiApiKey']);
    const currentApiKey = result.geminiApiKey || '';

    const panel = document.createElement('div');
    panel.className = 'modal';
    panel.style.display = 'flex';
    panel.innerHTML = `
      <div class="modal-overlay"></div>
      <div class="modal-content" style="max-width:600px;">
        <div class="modal-header">
          <h4>⚙️ Settings</h4>
          <button class="modal-close" data-action="close-settings">✕</button>
        </div>
        <div class="modal-body">
          <div style="display:grid;gap:1.5rem;">
            
            <!-- Theme -->
            <div class="setting-group">
              <label class="setting-label">
                <span>🎨 Theme</span>
                <select id="theme-select" class="setting-input">
                  <option value="dark" ${this.settings.theme === 'dark' ? 'selected' : ''}>Dark</option>
                  <option value="light" ${this.settings.theme === 'light' ? 'selected' : ''}>Light</option>
                  <option value="blue" ${this.settings.theme === 'blue' ? 'selected' : ''}>Blue</option>
                  <option value="purple" ${this.settings.theme === 'purple' ? 'selected' : ''}>Purple</option>
                </select>
              </label>
            </div>

            <!-- Auto Sync -->
            <div class="setting-group">
              <label class="setting-label">
                <span>🔄 Auto-sync with blockchain</span>
                <input type="checkbox" id="auto-sync" ${this.settings.autoSync ? 'checked' : ''} class="setting-checkbox">
              </label>
              <p class="setting-description">Automatically sync seeds when wallet is connected</p>
            </div>

            <!-- Notifications -->
            <div class="setting-group">
              <label class="setting-label">
                <span>🔔 Notifications</span>
                <input type="checkbox" id="notifications" ${this.settings.notifications ? 'checked' : ''} class="setting-checkbox">
              </label>
              <p class="setting-description">Show toast notifications for actions</p>
            </div>

            <!-- Analytics -->
            <div class="setting-group">
              <label class="setting-label">
                <span>📊 Usage Analytics</span>
                <input type="checkbox" id="analytics" ${this.settings.analytics ? 'checked' : ''} class="setting-checkbox">
              </label>
              <p class="setting-description">Track usage statistics locally</p>
            </div>

            <!-- Auto Capture -->
            <div class="setting-group">
              <label class="setting-label">
                <span>📸 Auto-capture pages</span>
                <input type="checkbox" id="auto-capture" ${this.settings.autoCapture ? 'checked' : ''} class="setting-checkbox">
              </label>
              <p class="setting-description">Automatically save visited pages</p>
            </div>

            <!-- AI Provider Selection -->
            <div class="setting-group">
              <label class="setting-label">
                <span>🤖 AI Provider</span>
                <select id="ai-provider" class="setting-input">
                  <option value="auto" ${this.settings.aiProvider === 'auto' ? 'selected' : ''}>Auto (Try Chrome AI first, fallback to Gemini)</option>
                  <option value="chrome" ${this.settings.aiProvider === 'chrome' ? 'selected' : ''}>Chrome AI Only</option>
                  <option value="gemini" ${this.settings.aiProvider === 'gemini' ? 'selected' : ''}>Gemini API Only</option>
                  <option value="both" ${this.settings.aiProvider === 'both' ? 'selected' : ''}>Both (Compare Results)</option>
                </select>
              </label>
              <p class="setting-description">Choose which AI to use for processing. "Both" shows results from Chrome AI and Gemini side-by-side.</p>
            </div>

            <!-- Export Format -->
            <div class="setting-group">
              <label class="setting-label">
                <span>📥 Default export format</span>
                <select id="export-format" class="setting-input">
                  <option value="json" ${this.settings.exportFormat === 'json' ? 'selected' : ''}>JSON</option>
                  <option value="csv" ${this.settings.exportFormat === 'csv' ? 'selected' : ''}>CSV</option>
                </select>
              </label>
            </div>

            <!-- Max Seeds -->
            <div class="setting-group">
              <label class="setting-label">
                <span>📦 Maximum seeds to store</span>
                <input type="number" id="max-seeds" value="${this.settings.maxSeeds}" min="100" max="10000" step="100" class="setting-input">
              </label>
              <p class="setting-description">Older seeds will be automatically removed</p>
            </div>

            <!-- Gemini API Key -->
            <div class="setting-group">
              <label class="setting-label">
                <span>🤖 Gemini API Key (Optional)</span>
              </label>
              <input type="password" id="gemini-api-key" value="${currentApiKey}" placeholder="Enter your Gemini API key..." class="setting-input" style="width:100%;margin-top:0.5rem;">
              <p class="setting-description">
                Get your free API key from <a href="https://makersuite.google.com/app/apikey" target="_blank" style="color:#60a5fa;">Google AI Studio</a>. 
                Falls back to built-in Chrome AI if not provided.
              </p>
            </div>

            <!-- AI Capabilities Status -->
            <div class="setting-group">
              <label class="setting-label">
                <span>🔍 AI Features Status</span>
              </label>
              <div id="ai-capabilities-status" style="margin-top:0.75rem;font-size:0.875rem;">
                <div style="color:#9CA3AF;">Checking capabilities...</div>
              </div>
              <p class="setting-description" style="margin-top:0.75rem;">
                To enable Chrome AI: Open <code style="background:rgba(0,0,0,0.2);padding:0.125rem 0.25rem;border-radius:4px;">chrome://flags</code> 
                and enable Gemini Nano APIs, then restart Chrome.
              </p>
            </div>

            <!-- Privacy Controls -->
            <div class="setting-group" style="border-top:1px solid rgba(255,255,255,0.1);padding-top:1.5rem;margin-top:1.5rem;">
              <label class="setting-label">
                <span>🔒 Privacy & Data Management</span>
              </label>
              <button class="btn-secondary" id="open-privacy-settings" style="margin-top:0.75rem;width:100%;">
                Configure Privacy Settings
              </button>
            </div>

            <!-- Storage Management -->
            <div class="setting-group">
              <label class="setting-label">
                <span>💾 Storage Management</span>
              </label>
              <div id="storage-stats" style="margin-top:0.75rem;font-size:0.875rem;">
                <div style="color:#9CA3AF;">Loading storage info...</div>
              </div>
              <button class="btn-secondary" id="open-storage-management" style="margin-top:0.75rem;width:100%;">
                Manage Storage
              </button>
            </div>

          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" data-action="close-settings">Cancel</button>
          <button class="btn-primary" id="save-settings">Save Settings</button>
        </div>
      </div>
    `;

    document.body.appendChild(panel);

    // Show AI capabilities status
    this.updateAICapabilitiesStatus(panel);

    // Event listeners
    panel.querySelectorAll('[data-action="close-settings"]').forEach(btn => {
      btn.addEventListener('click', () => panel.remove());
    });

    panel.querySelector('#save-settings').addEventListener('click', async () => {
      await this.saveSettingsFromPanel(panel);
      panel.remove();
    });

    panel.querySelector('.modal-overlay').addEventListener('click', () => {
      panel.remove();
    });

    // Theme preview
    panel.querySelector('#theme-select').addEventListener('change', (e) => {
      if (window.ThemeManager) {
        window.ThemeManager.setTheme(e.target.value);
      }
    });

    // Privacy settings button
    panel.querySelector('#open-privacy-settings').addEventListener('click', () => {
      panel.remove();
      this.showPrivacyPanel();
    });

    // Storage management button
    panel.querySelector('#open-storage-management').addEventListener('click', () => {
      panel.remove();
      this.showStoragePanel();
    });

    // Load storage stats
    this.updateStorageStats(panel);
  }

  async saveSettingsFromPanel(panel) {
    this.settings.theme = panel.querySelector('#theme-select').value;
    this.settings.autoSync = panel.querySelector('#auto-sync').checked;
    this.settings.notifications = panel.querySelector('#notifications').checked;
    this.settings.analytics = panel.querySelector('#analytics').checked;
    this.settings.autoCapture = panel.querySelector('#auto-capture').checked;
    this.settings.exportFormat = panel.querySelector('#export-format').value;
    this.settings.maxSeeds = parseInt(panel.querySelector('#max-seeds').value);
    this.settings.aiProvider = panel.querySelector('#ai-provider').value;

    // Save Gemini API key separately
    const geminiApiKey = panel.querySelector('#gemini-api-key').value.trim();
    if (geminiApiKey) {
      await chrome.storage.local.set({ geminiApiKey });
      if (window.AIService) {
        await window.AIService.setGeminiApiKey(geminiApiKey);
      }
    }

    await this.saveSettings();

    // Apply theme
    if (window.ThemeManager) {
      await window.ThemeManager.setTheme(this.settings.theme);
    }

    // Show success message
    if (window.app && window.app.ui) {
      window.app.ui.showToast('Settings saved successfully', 'success');
    }
  }

  async updateAICapabilitiesStatus(panel) {
    const statusDiv = panel.querySelector('#ai-capabilities-status');
    if (!statusDiv) return;

    if (window.AIService) {
      const caps = window.AIService.getCapabilities();
      
      const statusItems = [
        { name: 'Chrome Summarizer', available: caps.summarizer, icon: '✨' },
        { name: 'Chrome Translator', available: caps.translator, icon: '🌐' },
        { name: 'Chrome Rewriter', available: caps.rewriter, icon: '✍️' },
        { name: 'Chrome Writer', available: caps.writer, icon: '📝' },
        { name: 'Gemini API', available: caps.gemini, icon: '🤖' }
      ];

      const html = statusItems.map(item => `
        <div style="display:flex;align-items:center;gap:0.5rem;padding:0.5rem;background:rgba(255,255,255,0.02);border-radius:6px;margin-bottom:0.5rem;">
          <span>${item.icon}</span>
          <span style="flex:1;color:#E6E7E9;">${item.name}</span>
          <span style="color:${item.available ? '#10b981' : '#ef4444'};font-weight:600;">
            ${item.available ? '✓ Available' : '✗ Not Available'}
          </span>
        </div>
      `).join('');

      statusDiv.innerHTML = html;
    } else {
      statusDiv.innerHTML = '<div style="color:#ef4444;">AI Service not initialized</div>';
    }
  }

  async updateStorageStats(panel) {
    const statsDiv = panel.querySelector('#storage-stats');
    if (!statsDiv) return;

    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_STORAGE_STATS' });
      
      // Defensive check for response structure
      if (!response) {
        throw new Error('No response from background service');
      }
      
      // Use stats from response, whether success is true or false
      // This handles cases where the service returns default values on error
      const stats = response.stats || {};
      
      // Display stats with fallback values
      statsDiv.innerHTML = `
        <div style="display:grid;gap:0.5rem;">
          <div style="display:flex;justify-content:space-between;padding:0.5rem;background:rgba(255,255,255,0.02);border-radius:6px;">
            <span>Usage:</span>
            <span style="color:#60a5fa;font-weight:600;">${stats.percentageFormatted || '0%'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:0.5rem;background:rgba(255,255,255,0.02);border-radius:6px;">
            <span>Used:</span>
            <span>${stats.usageFormatted || '0 Bytes'} / ${stats.quotaFormatted || '0 Bytes'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:0.5rem;background:rgba(255,255,255,0.02);border-radius:6px;">
            <span>Seeds:</span>
            <span>${stats.seeds ?? 0}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:0.5rem;background:rgba(255,255,255,0.02);border-radius:6px;">
            <span>Screenshots:</span>
            <span>${stats.screenshots ?? 0}</span>
          </div>
          <div style="display:flex;justify-content:space-between;padding:0.5rem;background:rgba(255,255,255,0.02);border-radius:6px;">
            <span>Embeddings:</span>
            <span>${stats.embeddings ?? 0}</span>
          </div>
        </div>
      `;
      
      // Show warning if request failed but we're displaying defaults
      if (!response.success) {
        const warningDiv = document.createElement('div');
        warningDiv.style.cssText = 'margin-top:0.5rem;padding:0.5rem;background:rgba(239,68,68,0.1);border-radius:6px;color:#ef4444;font-size:0.75rem;';
        warningDiv.textContent = '⚠️ Unable to load current stats. Showing defaults.';
        statsDiv.appendChild(warningDiv);
      }
    } catch (err) {
      console.error('[Settings] Failed to load storage stats:', err);
      statsDiv.innerHTML = `
        <div style="color:#ef4444;padding:0.5rem;background:rgba(239,68,68,0.1);border-radius:6px;">
          <div style="font-weight:600;margin-bottom:0.25rem;">⚠️ Failed to load storage info</div>
          <div style="font-size:0.75rem;opacity:0.8;">${err.message || 'Unknown error'}</div>
        </div>
      `;
    }
  }

  async showPrivacyPanel() {
    // Load privacy settings
    const response = await chrome.runtime.sendMessage({ type: 'GET_PRIVACY_SETTINGS' });
    const privacySettings = response.success ? response.settings : {};

    const panel = document.createElement('div');
    panel.className = 'modal';
    panel.style.display = 'flex';
    panel.innerHTML = `
      <div class="modal-overlay"></div>
      <div class="modal-content" style="max-width:700px;">
        <div class="modal-header">
          <h4>🔒 Privacy Settings</h4>
          <button class="modal-close" data-action="close-privacy">✕</button>
        </div>
        <div class="modal-body">
          <div style="display:grid;gap:1.5rem;">
            
            <!-- Capture Enabled -->
            <div class="setting-group">
              <label class="setting-label">
                <span>📸 Enable automatic capture</span>
                <input type="checkbox" id="privacy-capture-enabled" ${privacySettings.captureEnabled !== false ? 'checked' : ''} class="setting-checkbox">
              </label>
              <p class="setting-description">Automatically capture visited pages</p>
            </div>

            <!-- Auto Skip Sensitive -->
            <div class="setting-group">
              <label class="setting-label">
                <span>🛡️ Auto-skip sensitive pages</span>
                <input type="checkbox" id="privacy-auto-skip" ${privacySettings.autoSkipSensitive !== false ? 'checked' : ''} class="setting-checkbox">
              </label>
              <p class="setting-description">Automatically skip banking, medical, and other sensitive sites</p>
            </div>

            <!-- Data Retention -->
            <div class="setting-group">
              <label class="setting-label">
                <span>🗓️ Data retention (days)</span>
                <input type="number" id="privacy-retention-days" value="${privacySettings.dataRetentionDays || 90}" min="0" max="365" class="setting-input">
              </label>
              <p class="setting-description">Automatically delete data older than this many days (0 = keep forever)</p>
            </div>

            <!-- Auto Cleanup -->
            <div class="setting-group">
              <label class="setting-label">
                <span>🧹 Enable auto-cleanup</span>
                <input type="checkbox" id="privacy-auto-cleanup" ${privacySettings.autoCleanup !== false ? 'checked' : ''} class="setting-checkbox">
              </label>
              <p class="setting-description">Automatically clean up old data based on retention policy</p>
            </div>

            <!-- Excluded Domains -->
            <div class="setting-group">
              <label class="setting-label">
                <span>🚫 Excluded domains</span>
              </label>
              <div id="excluded-domains-list" style="margin-top:0.75rem;max-height:200px;overflow-y:auto;">
                ${(privacySettings.excludedDomains || []).map(domain => `
                  <div style="display:flex;align-items:center;gap:0.5rem;padding:0.5rem;background:rgba(255,255,255,0.02);border-radius:6px;margin-bottom:0.5rem;">
                    <span style="flex:1;">${domain}</span>
                    <button class="btn-icon" data-action="remove-domain" data-domain="${domain}">✕</button>
                  </div>
                `).join('')}
              </div>
              <div style="display:flex;gap:0.5rem;margin-top:0.75rem;">
                <input type="text" id="new-excluded-domain" placeholder="example.com" class="setting-input" style="flex:1;">
                <button class="btn-secondary" id="add-excluded-domain">Add</button>
              </div>
              <p class="setting-description" style="margin-top:0.75rem;">Pages from these domains will not be captured</p>
            </div>

            <!-- Privacy Report -->
            <div class="setting-group" style="border-top:1px solid rgba(255,255,255,0.1);padding-top:1.5rem;">
              <label class="setting-label">
                <span>📊 Privacy Report</span>
              </label>
              <button class="btn-secondary" id="view-privacy-report" style="margin-top:0.75rem;width:100%;">
                View Privacy Report
              </button>
            </div>

            <!-- Clear All Data -->
            <div class="setting-group" style="border-top:1px solid rgba(255,255,255,0.1);padding-top:1.5rem;">
              <label class="setting-label">
                <span style="color:#ef4444;">⚠️ Danger Zone</span>
              </label>
              <button class="btn-danger" id="clear-all-data" style="margin-top:0.75rem;width:100%;background:#ef4444;color:white;">
                Clear All Data
              </button>
              <p class="setting-description" style="margin-top:0.75rem;color:#ef4444;">
                This will permanently delete all seeds, screenshots, embeddings, and chat history. This action cannot be undone.
              </p>
            </div>

          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" data-action="close-privacy">Cancel</button>
          <button class="btn-primary" id="save-privacy-settings">Save Settings</button>
        </div>
      </div>
    `;

    document.body.appendChild(panel);

    // Event listeners
    panel.querySelectorAll('[data-action="close-privacy"]').forEach(btn => {
      btn.addEventListener('click', () => panel.remove());
    });

    panel.querySelector('.modal-overlay').addEventListener('click', () => panel.remove());

    // Add excluded domain
    panel.querySelector('#add-excluded-domain').addEventListener('click', () => {
      const input = panel.querySelector('#new-excluded-domain');
      const domain = input.value.trim();
      if (domain) {
        this.addExcludedDomain(panel, domain);
        input.value = '';
      }
    });

    // Remove excluded domain
    panel.querySelectorAll('[data-action="remove-domain"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const domain = btn.dataset.domain;
        this.removeExcludedDomain(panel, domain);
      });
    });

    // View privacy report
    panel.querySelector('#view-privacy-report').addEventListener('click', () => {
      this.showPrivacyReport();
    });

    // Clear all data
    panel.querySelector('#clear-all-data').addEventListener('click', async () => {
      if (confirm('Are you sure you want to delete ALL data? This cannot be undone!')) {
        if (confirm('This is your last chance. Really delete everything?')) {
          try {
            await chrome.runtime.sendMessage({ type: 'CLEAR_ALL_DATA' });
            alert('All data has been cleared.');
            panel.remove();
          } catch (err) {
            alert('Failed to clear data: ' + err.message);
          }
        }
      }
    });

    // Save settings
    panel.querySelector('#save-privacy-settings').addEventListener('click', async () => {
      await this.savePrivacySettings(panel);
      panel.remove();
    });
  }

  async addExcludedDomain(panel, domain) {
    try {
      await chrome.runtime.sendMessage({
        type: 'UPDATE_PRIVACY_SETTINGS',
        key: 'excludedDomains',
        value: domain,
        action: 'add'
      });
      
      // Refresh panel
      panel.remove();
      this.showPrivacyPanel();
    } catch (err) {
      alert('Failed to add domain: ' + err.message);
    }
  }

  async removeExcludedDomain(panel, domain) {
    try {
      await chrome.runtime.sendMessage({
        type: 'UPDATE_PRIVACY_SETTINGS',
        key: 'excludedDomains',
        value: domain,
        action: 'remove'
      });
      
      // Refresh panel
      panel.remove();
      this.showPrivacyPanel();
    } catch (err) {
      alert('Failed to remove domain: ' + err.message);
    }
  }

  async savePrivacySettings(panel) {
    const settings = {
      captureEnabled: panel.querySelector('#privacy-capture-enabled').checked,
      autoSkipSensitive: panel.querySelector('#privacy-auto-skip').checked,
      dataRetentionDays: parseInt(panel.querySelector('#privacy-retention-days').value),
      autoCleanup: panel.querySelector('#privacy-auto-cleanup').checked
    };

    try {
      for (const [key, value] of Object.entries(settings)) {
        await chrome.runtime.sendMessage({
          type: 'UPDATE_PRIVACY_SETTINGS',
          key,
          value
        });
      }
      
      if (window.app && window.app.ui) {
        window.app.ui.showToast('Privacy settings saved', 'success');
      }
    } catch (err) {
      alert('Failed to save settings: ' + err.message);
    }
  }

  async showPrivacyReport() {
    alert('Privacy report feature coming soon!');
  }

  async showStoragePanel() {
    // Load storage stats with defensive checks
    let response;
    try {
      response = await chrome.runtime.sendMessage({ type: 'GET_STORAGE_STATS' });
    } catch (err) {
      console.error('[Settings] Failed to get storage stats:', err);
      response = { success: false, stats: {} };
    }
    
    // Use stats from response with fallback to empty object
    const stats = response?.stats || {};

    const panel = document.createElement('div');
    panel.className = 'modal';
    panel.style.display = 'flex';
    panel.innerHTML = `
      <div class="modal-overlay"></div>
      <div class="modal-content" style="max-width:700px;">
        <div class="modal-header">
          <h4>💾 Storage Management</h4>
          <button class="modal-close" data-action="close-storage">✕</button>
        </div>
        <div class="modal-body">
          <div style="display:grid;gap:1.5rem;">
            
            <!-- Storage Overview -->
            <div class="setting-group">
              <label class="setting-label">
                <span>📊 Storage Overview</span>
              </label>
              <div style="margin-top:0.75rem;">
                <div style="background:rgba(255,255,255,0.05);border-radius:8px;padding:1rem;">
                  <div style="display:flex;justify-content:space-between;margin-bottom:0.5rem;">
                    <span>Usage:</span>
                    <span style="color:#60a5fa;font-weight:600;">${stats.percentageFormatted || '0%'}</span>
                  </div>
                  <div style="height:8px;background:rgba(255,255,255,0.1);border-radius:4px;overflow:hidden;">
                    <div style="height:100%;background:linear-gradient(90deg, #667eea 0%, #764ba2 100%);width:${stats.percentage || 0}%;transition:width 0.3s;"></div>
                  </div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-top:1rem;">
                    <div>
                      <div style="color:#9CA3AF;font-size:0.875rem;">Used</div>
                      <div style="font-weight:600;">${stats.usageFormatted || '0 Bytes'}</div>
                    </div>
                    <div>
                      <div style="color:#9CA3AF;font-size:0.875rem;">Available</div>
                      <div style="font-weight:600;">${stats.availableFormatted || '0 Bytes'}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Data Breakdown -->
            <div class="setting-group">
              <label class="setting-label">
                <span>📦 Data Breakdown</span>
              </label>
              <div style="display:grid;gap:0.5rem;margin-top:0.75rem;">
                <div style="display:flex;justify-content:space-between;padding:0.75rem;background:rgba(255,255,255,0.02);border-radius:6px;">
                  <span>Seeds</span>
                  <span style="font-weight:600;">${stats.seeds || 0}</span>
                </div>
                <div style="display:flex;justify-content:space-between;padding:0.75rem;background:rgba(255,255,255,0.02);border-radius:6px;">
                  <span>Screenshots</span>
                  <span style="font-weight:600;">${stats.screenshots || 0}</span>
                </div>
                <div style="display:flex;justify-content:space-between;padding:0.75rem;background:rgba(255,255,255,0.02);border-radius:6px;">
                  <span>Embeddings</span>
                  <span style="font-weight:600;">${stats.embeddings || 0}</span>
                </div>
              </div>
            </div>

            <!-- Cleanup Options -->
            <div class="setting-group" style="border-top:1px solid rgba(255,255,255,0.1);padding-top:1.5rem;">
              <label class="setting-label">
                <span>🧹 Cleanup Options</span>
              </label>
              
              <div style="margin-top:1rem;">
                <label class="setting-label">
                  <input type="checkbox" id="cleanup-screenshots" checked class="setting-checkbox">
                  <span>Delete old screenshots (keep 1000 most recent)</span>
                </label>
              </div>
              
              <div style="margin-top:0.75rem;">
                <label class="setting-label">
                  <input type="checkbox" id="cleanup-compress" checked class="setting-checkbox">
                  <span>Compress existing screenshots</span>
                </label>
              </div>
              
              <div style="margin-top:0.75rem;">
                <label class="setting-label">
                  <input type="checkbox" id="cleanup-seeds" class="setting-checkbox">
                  <span>Delete old seeds (keep 10000 most recent)</span>
                </label>
              </div>

              <button class="btn-primary" id="run-cleanup" style="margin-top:1rem;width:100%;">
                Run Cleanup
              </button>
            </div>

          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" data-action="close-storage">Close</button>
        </div>
      </div>
    `;

    document.body.appendChild(panel);

    // Event listeners
    panel.querySelectorAll('[data-action="close-storage"]').forEach(btn => {
      btn.addEventListener('click', () => panel.remove());
    });

    panel.querySelector('.modal-overlay').addEventListener('click', () => panel.remove());

    // Run cleanup
    panel.querySelector('#run-cleanup').addEventListener('click', async () => {
      const options = {
        deleteOldScreenshots: panel.querySelector('#cleanup-screenshots').checked,
        compressScreenshots: panel.querySelector('#cleanup-compress').checked,
        deleteOldSeeds: panel.querySelector('#cleanup-seeds').checked
      };

      const btn = panel.querySelector('#run-cleanup');
      btn.disabled = true;
      btn.textContent = 'Running cleanup...';

      try {
        const response = await chrome.runtime.sendMessage({
          type: 'MANUAL_CLEANUP',
          options
        });

        if (response.success) {
          const results = response.results;
          alert(`Cleanup complete!\n\nScreenshots deleted: ${results.screenshotsDeleted}\nScreenshots compressed: ${results.screenshotsCompressed}\nSeeds deleted: ${results.seedsDeleted}\nSpace saved: ${(results.spaceSaved / 1024 / 1024).toFixed(2)} MB`);
          
          // Refresh panel
          panel.remove();
          this.showStoragePanel();
        }
      } catch (err) {
        alert('Cleanup failed: ' + err.message);
        btn.disabled = false;
        btn.textContent = 'Run Cleanup';
      }
    });
  }

  /**
   * Show Blockchain Settings Panel
   * Requirements: 5.1, 5.2, 5.3, 5.4, 3.5
   */
  async showBlockchainSettings() {
    // Load blockchain configuration and validate connection
    let config, validation;
    
    try {
      // Get services from background
      const response = await chrome.runtime.sendMessage({ 
        type: 'GET_BLOCKCHAIN_CONFIG' 
      });
      
      if (response && response.success) {
        config = response.config;
      } else {
        // Fallback to default config
        config = {
          networks: {
            hardhat: {
              name: 'Hardhat Local',
              rpcUrl: 'http://localhost:8545',
              chainId: '0x7a69',
              chainIdDecimal: 31337
            },
            sepolia: {
              name: 'Sepolia Testnet',
              rpcUrl: 'https://sepolia.infura.io/v3/YOUR_KEY',
              chainId: '0xaa36a7',
              chainIdDecimal: 11155111
            }
          },
          activeNetwork: 'hardhat',
          contractAddress: null,
          autoSwitch: true
        };
      }
      
      // Get validation results
      const validationResponse = await chrome.runtime.sendMessage({
        type: 'VALIDATE_BLOCKCHAIN_CONNECTION'
      });
      
      if (validationResponse && validationResponse.success) {
        validation = validationResponse.validation;
      } else {
        // Default validation state
        validation = {
          metamaskInstalled: false,
          hardhatRunning: false,
          correctNetwork: false,
          contractDeployed: false,
          errors: [],
          warnings: []
        };
      }
      
    } catch (err) {
      console.error('[Settings] Failed to load blockchain settings:', err);
      // Use defaults
      config = {
        networks: {
          hardhat: {
            name: 'Hardhat Local',
            rpcUrl: 'http://localhost:8545',
            chainId: '0x7a69',
            chainIdDecimal: 31337
          },
          sepolia: {
            name: 'Sepolia Testnet',
            rpcUrl: 'https://sepolia.infura.io/v3/YOUR_KEY',
            chainId: '0xaa36a7',
            chainIdDecimal: 11155111
          }
        },
        activeNetwork: 'hardhat',
        contractAddress: null,
        autoSwitch: true
      };
      validation = {
        metamaskInstalled: false,
        hardhatRunning: false,
        correctNetwork: false,
        contractDeployed: false,
        errors: [],
        warnings: []
      };
    }
    
    const panel = document.createElement('div');
    panel.className = 'modal';
    panel.style.display = 'flex';
    panel.innerHTML = `
      <div class="modal-overlay"></div>
      <div class="modal-content" style="max-width:700px;">
        <div class="modal-header">
          <h4>⛓️ Blockchain Settings</h4>
          <button class="modal-close" data-action="close-blockchain">✕</button>
        </div>
        <div class="modal-body">
          <div style="display:grid;gap:1.5rem;">
            
            <!-- Connection Status -->
            <div class="setting-group">
              <label class="setting-label">
                <span>📡 Connection Status</span>
              </label>
              <div id="connection-status" style="margin-top:0.75rem;">
                ${this.renderConnectionStatus(validation)}
              </div>
              <div style="display:flex;gap:0.5rem;margin-top:1rem;">
                <button class="btn-secondary" id="check-connection-btn" style="flex:1;">
                  Check Connection
                </button>
                <button class="btn-primary" id="switch-network-btn" style="flex:1;">
                  Switch to Hardhat
                </button>
              </div>
            </div>

            <!-- Network Selection -->
            <div class="setting-group">
              <label class="setting-label">
                <span>🌐 Active Network</span>
              </label>
              <select id="network-select" class="setting-input" style="margin-top:0.75rem;">
                <option value="hardhat" ${config.activeNetwork === 'hardhat' ? 'selected' : ''}>
                  Hardhat Local (localhost:8545)
                </option>
                <option value="sepolia" ${config.activeNetwork === 'sepolia' ? 'selected' : ''}>
                  Sepolia Testnet
                </option>
              </select>
              <p class="setting-description" style="margin-top:0.5rem;">
                Select which network to use for blockchain operations
              </p>
            </div>

            <!-- Contract Address -->
            <div class="setting-group">
              <label class="setting-label">
                <span>📄 Contract Address</span>
              </label>
              <input 
                type="text" 
                id="contract-address-input"
                value="${config.contractAddress || ''}"
                placeholder="0x..."
                class="setting-input"
                style="margin-top:0.75rem;width:100%;font-family:monospace;"
              />
              <p class="setting-description" style="margin-top:0.5rem;">
                Enter the deployed contract address (0x followed by 40 hex characters)
              </p>
              <button class="btn-secondary" id="save-contract-btn" style="margin-top:0.5rem;width:100%;">
                Save Contract Address
              </button>
            </div>

            <!-- Auto-Switch -->
            <div class="setting-group">
              <label class="setting-label">
                <input type="checkbox" id="auto-switch-checkbox" ${config.autoSwitch ? 'checked' : ''} class="setting-checkbox">
                <span>Automatically switch to Hardhat network on startup</span>
              </label>
              <p class="setting-description" style="margin-top:0.5rem;">
                When enabled, the extension will automatically switch MetaMask to Hardhat when it detects the node is running
              </p>
            </div>

          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" data-action="close-blockchain">Close</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(panel);
    
    // Attach event listeners
    this.attachBlockchainSettingsListeners(panel);
  }

  /**
   * Render connection status display
   * Requirement 3.5: Connection status display with validation results
   */
  renderConnectionStatus(validation) {
    const items = [
      { label: 'MetaMask Installed', status: validation.metamaskInstalled, icon: '🦊' },
      { label: 'Hardhat Node Running', status: validation.hardhatRunning, icon: '⚡' },
      { label: 'Correct Network', status: validation.correctNetwork, icon: '🌐' },
      { label: 'Contract Deployed', status: validation.contractDeployed, icon: '📄' }
    ];
    
    let html = '<div style="display:grid;gap:0.5rem;">';
    
    items.forEach(item => {
      const statusIcon = item.status ? '✅' : '❌';
      const color = item.status ? '#10b981' : '#ef4444';
      html += `
        <div style="display:flex;align-items:center;gap:0.5rem;padding:0.5rem;background:rgba(255,255,255,0.02);border-radius:6px;">
          <span>${item.icon}</span>
          <span style="flex:1;color:#E6E7E9;">${item.label}</span>
          <span style="color:${color};font-weight:600;">${statusIcon}</span>
        </div>
      `;
    });
    
    html += '</div>';
    
    // Add errors if any
    if (validation.errors && validation.errors.length > 0) {
      html += '<div style="margin-top:1rem;">';
      validation.errors.forEach(err => {
        html += `
          <div style="background:rgba(239,68,68,0.1);border-left:3px solid #ef4444;padding:0.75rem;margin-bottom:0.5rem;border-radius:4px;">
            <div style="font-weight:600;margin-bottom:0.25rem;color:#ef4444;">${err.message}</div>
            <div style="font-size:0.875rem;opacity:0.8;">💡 ${err.action}</div>
          </div>
        `;
      });
      html += '</div>';
    }
    
    // Add warnings if any
    if (validation.warnings && validation.warnings.length > 0) {
      html += '<div style="margin-top:1rem;">';
      validation.warnings.forEach(warn => {
        html += `
          <div style="background:rgba(251,191,36,0.1);border-left:3px solid #fbbf24;padding:0.75rem;margin-bottom:0.5rem;border-radius:4px;">
            <div style="font-weight:600;margin-bottom:0.25rem;color:#fbbf24;">${warn.message}</div>
            <div style="font-size:0.875rem;opacity:0.8;">💡 ${warn.action}</div>
          </div>
        `;
      });
      html += '</div>';
    }
    
    return html;
  }

  /**
   * Attach event listeners to blockchain settings panel
   * Requirements: 5.1, 5.2, 5.3, 5.4
   */
  attachBlockchainSettingsListeners(panel) {
    // Close buttons
    panel.querySelectorAll('[data-action="close-blockchain"]').forEach(btn => {
      btn.addEventListener('click', () => panel.remove());
    });

    panel.querySelector('.modal-overlay').addEventListener('click', () => {
      panel.remove();
    });

    // Check Connection button
    panel.querySelector('#check-connection-btn').addEventListener('click', async () => {
      const btn = panel.querySelector('#check-connection-btn');
      const originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Checking...';
      
      try {
        const response = await chrome.runtime.sendMessage({
          type: 'VALIDATE_BLOCKCHAIN_CONNECTION'
        });
        
        if (response && response.success) {
          // Update connection status display
          const statusDiv = panel.querySelector('#connection-status');
          statusDiv.innerHTML = this.renderConnectionStatus(response.validation);
          
          if (window.app && window.app.ui) {
            window.app.ui.showToast('Connection check complete', 'success');
          }
        } else {
          if (window.app && window.app.ui) {
            window.app.ui.showToast('Failed to check connection', 'error');
          }
        }
      } catch (err) {
        console.error('[Settings] Connection check failed:', err);
        if (window.app && window.app.ui) {
          window.app.ui.showToast('Connection check error: ' + err.message, 'error');
        }
      } finally {
        btn.disabled = false;
        btn.textContent = originalText;
      }
    });

    // Switch Network button
    panel.querySelector('#switch-network-btn').addEventListener('click', async () => {
      const btn = panel.querySelector('#switch-network-btn');
      const originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Switching...';
      
      try {
        const response = await chrome.runtime.sendMessage({
          type: 'SWITCH_TO_HARDHAT'
        });
        
        if (response && response.success) {
          if (window.app && window.app.ui) {
            window.app.ui.showToast(`Switched to ${response.network}`, 'success');
          }
          
          // Refresh connection status
          setTimeout(async () => {
            const validationResponse = await chrome.runtime.sendMessage({
              type: 'VALIDATE_BLOCKCHAIN_CONNECTION'
            });
            
            if (validationResponse && validationResponse.success) {
              const statusDiv = panel.querySelector('#connection-status');
              statusDiv.innerHTML = this.renderConnectionStatus(validationResponse.validation);
            }
          }, 1000);
        } else {
          // Show error with manual instructions if available
          let errorMsg = response.error || 'Failed to switch network';
          
          if (response.manualInstructions) {
            const instructions = response.manualInstructions;
            errorMsg = `${errorMsg}\n\n${instructions.title}:\n${instructions.steps.join('\n')}`;
          }
          
          if (window.app && window.app.ui) {
            window.app.ui.showToast(errorMsg, 'error');
          } else {
            alert(errorMsg);
          }
        }
      } catch (err) {
        console.error('[Settings] Network switch failed:', err);
        if (window.app && window.app.ui) {
          window.app.ui.showToast('Network switch error: ' + err.message, 'error');
        } else {
          alert('Network switch error: ' + err.message);
        }
      } finally {
        btn.disabled = false;
        btn.textContent = originalText;
      }
    });

    // Save Contract Address button
    panel.querySelector('#save-contract-btn').addEventListener('click', async () => {
      const input = panel.querySelector('#contract-address-input');
      const address = input.value.trim();
      const btn = panel.querySelector('#save-contract-btn');
      
      if (!address) {
        if (window.app && window.app.ui) {
          window.app.ui.showToast('Please enter a contract address', 'error');
        } else {
          alert('Please enter a contract address');
        }
        return;
      }
      
      // Validate address format
      if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
        if (window.app && window.app.ui) {
          window.app.ui.showToast('Invalid address format. Expected 0x followed by 40 hex characters', 'error');
        } else {
          alert('Invalid address format. Expected 0x followed by 40 hex characters');
        }
        return;
      }
      
      btn.disabled = true;
      const originalText = btn.textContent;
      btn.textContent = 'Saving...';
      
      try {
        const response = await chrome.runtime.sendMessage({
          type: 'SET_CONTRACT_ADDRESS',
          address: address
        });
        
        if (response && response.success) {
          if (window.app && window.app.ui) {
            window.app.ui.showToast('Contract address saved', 'success');
          }
          
          // Refresh connection status to verify contract
          setTimeout(async () => {
            const validationResponse = await chrome.runtime.sendMessage({
              type: 'VALIDATE_BLOCKCHAIN_CONNECTION'
            });
            
            if (validationResponse && validationResponse.success) {
              const statusDiv = panel.querySelector('#connection-status');
              statusDiv.innerHTML = this.renderConnectionStatus(validationResponse.validation);
            }
          }, 500);
        } else {
          if (window.app && window.app.ui) {
            window.app.ui.showToast(response.error || 'Failed to save contract address', 'error');
          } else {
            alert(response.error || 'Failed to save contract address');
          }
        }
      } catch (err) {
        console.error('[Settings] Failed to save contract address:', err);
        if (window.app && window.app.ui) {
          window.app.ui.showToast('Error saving contract address: ' + err.message, 'error');
        } else {
          alert('Error saving contract address: ' + err.message);
        }
      } finally {
        btn.disabled = false;
        btn.textContent = originalText;
      }
    });

    // Network selection change
    panel.querySelector('#network-select').addEventListener('change', async (e) => {
      const networkName = e.target.value;
      
      try {
        const response = await chrome.runtime.sendMessage({
          type: 'SET_ACTIVE_NETWORK',
          network: networkName
        });
        
        if (response && response.success) {
          if (window.app && window.app.ui) {
            window.app.ui.showToast(`Active network set to ${networkName}`, 'success');
          }
        } else {
          if (window.app && window.app.ui) {
            window.app.ui.showToast('Failed to set active network', 'error');
          }
        }
      } catch (err) {
        console.error('[Settings] Failed to set active network:', err);
        if (window.app && window.app.ui) {
          window.app.ui.showToast('Error setting network: ' + err.message, 'error');
        }
      }
    });

    // Auto-switch toggle
    panel.querySelector('#auto-switch-checkbox').addEventListener('change', async (e) => {
      const enabled = e.target.checked;
      
      try {
        const response = await chrome.runtime.sendMessage({
          type: 'SET_AUTO_SWITCH',
          enabled: enabled
        });
        
        if (response && response.success) {
          if (window.app && window.app.ui) {
            window.app.ui.showToast(`Auto-switch ${enabled ? 'enabled' : 'disabled'}`, 'success');
          }
        } else {
          if (window.app && window.app.ui) {
            window.app.ui.showToast('Failed to update auto-switch setting', 'error');
          }
          // Revert checkbox
          e.target.checked = !enabled;
        }
      } catch (err) {
        console.error('[Settings] Failed to set auto-switch:', err);
        if (window.app && window.app.ui) {
          window.app.ui.showToast('Error updating auto-switch: ' + err.message, 'error');
        }
        // Revert checkbox
        e.target.checked = !enabled;
      }
    });
  }
}

window.SettingsPanel = new SettingsPanel();
