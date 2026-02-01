// Context Menu - Right-click menu for seeds

class ContextMenu {
  constructor() {
    this.menu = null;
    this.currentSeed = null;
    this.init();
  }

  init() {
    // Close menu on click outside
    document.addEventListener('click', (e) => {
      if (this.menu && !this.menu.contains(e.target)) {
        this.hide();
      }
    });

    // Close menu on scroll
    document.addEventListener('scroll', () => {
      this.hide();
    }, true);
  }

  show(x, y, seed, options = {}) {
    this.hide(); // Hide any existing menu
    this.currentSeed = seed;

    this.menu = document.createElement('div');
    this.menu.className = 'context-menu';
    this.menu.style.cssText = `
      position: fixed;
      left: ${x}px;
      top: ${y}px;
      background: linear-gradient(145deg, #1a1d26, #14161d);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 12px;
      padding: 0.5rem;
      min-width: 200px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
      z-index: 10000;
      animation: slideUp 0.2s ease-out;
    `;

    const menuItems = [
      { icon: '📋', label: 'Copy URL', action: 'copy-url' },
      { icon: '🔗', label: 'Open in New Tab', action: 'open-tab' },
      { icon: '✏️', label: 'Edit', action: 'edit' },
      { icon: '🏷️', label: 'Add Tag', action: 'add-tag' },
      { divider: true },
      { icon: '⛓️', label: 'Save to Blockchain', action: 'save-blockchain', disabled: !options.walletConnected },
      { divider: true },
      { icon: '🗑️', label: 'Delete', action: 'delete', danger: true }
    ];

    menuItems.forEach(item => {
      if (item.divider) {
        const divider = document.createElement('div');
        divider.style.cssText = `
          height: 1px;
          background: rgba(255, 255, 255, 0.08);
          margin: 0.5rem 0;
        `;
        this.menu.appendChild(divider);
      } else {
        const menuItem = document.createElement('button');
        menuItem.className = 'context-menu-item';
        menuItem.style.cssText = `
          width: 100%;
          padding: 0.75rem;
          background: transparent;
          border: none;
          border-radius: 8px;
          color: ${item.danger ? '#ef4444' : '#E6E7E9'};
          font-size: 0.875rem;
          text-align: left;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 0.75rem;
          transition: all 0.2s ease;
          ${item.disabled ? 'opacity: 0.5; cursor: not-allowed;' : ''}
        `;

        menuItem.innerHTML = `
          <span style="font-size: 1.1rem;">${item.icon}</span>
          <span>${item.label}</span>
        `;

        if (!item.disabled) {
          menuItem.addEventListener('mouseenter', () => {
            menuItem.style.background = 'rgba(255, 255, 255, 0.05)';
          });

          menuItem.addEventListener('mouseleave', () => {
            menuItem.style.background = 'transparent';
          });

          menuItem.addEventListener('click', () => {
            this.handleAction(item.action, seed);
            this.hide();
          });
        }

        this.menu.appendChild(menuItem);
      }
    });

    document.body.appendChild(this.menu);

    // Adjust position if menu goes off screen
    const rect = this.menu.getBoundingClientRect();
    if (rect.right > window.innerWidth) {
      this.menu.style.left = `${x - rect.width}px`;
    }
    if (rect.bottom > window.innerHeight) {
      this.menu.style.top = `${y - rect.height}px`;
    }
  }

  hide() {
    if (this.menu) {
      this.menu.remove();
      this.menu = null;
    }
  }

  async handleAction(action, seed) {
    switch (action) {
      case 'copy-url':
        await navigator.clipboard.writeText(seed.url);
        if (window.app?.ui) {
          window.app.ui.showToast('URL copied to clipboard', 'success');
        }
        break;

      case 'open-tab':
        chrome.tabs.create({ url: seed.url });
        break;

      case 'edit':
        this.showEditDialog(seed);
        break;

      case 'add-tag':
        this.showTagDialog(seed);
        break;

      case 'save-blockchain':
        await this.saveToBlockchain(seed);
        break;

      case 'delete':
        if (confirm('Are you sure you want to delete this seed?')) {
          await this.deleteSeed(seed);
        }
        break;
    }
  }

  showEditDialog(seed) {
    const dialog = document.createElement('div');
    dialog.className = 'modal';
    dialog.style.display = 'flex';
    dialog.innerHTML = `
      <div class="modal-overlay"></div>
      <div class="modal-content">
        <div class="modal-header">
          <h4>✏️ Edit Seed</h4>
          <button class="modal-close" data-action="close-modal">✕</button>
        </div>
        <div class="modal-body">
          <div style="display:grid;gap:1rem;">
            <div>
              <label style="display:block;margin-bottom:0.5rem;color:#9CA3AF;font-size:0.875rem;">Title</label>
              <input type="text" id="edit-title" value="${seed.title || ''}" class="setting-input" style="width:100%;">
            </div>
            <div>
              <label style="display:block;margin-bottom:0.5rem;color:#9CA3AF;font-size:0.875rem;">URL</label>
              <input type="text" id="edit-url" value="${seed.url || ''}" class="setting-input" style="width:100%;">
            </div>
            <div>
              <label style="display:block;margin-bottom:0.5rem;color:#9CA3AF;font-size:0.875rem;">Tag</label>
              <input type="text" id="edit-tag" value="${seed.tag || ''}" class="setting-input" style="width:100%;">
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" data-action="close-modal">Cancel</button>
          <button class="btn-primary" id="save-edit">Save</button>
        </div>
      </div>
    `;

    document.body.appendChild(dialog);

    // Close button handlers
    dialog.querySelectorAll('[data-action="close-modal"]').forEach(btn => {
      btn.addEventListener('click', () => dialog.remove());
    });

    dialog.querySelector('#save-edit').addEventListener('click', async () => {
      const title = dialog.querySelector('#edit-title').value;
      const url = dialog.querySelector('#edit-url').value;
      const tag = dialog.querySelector('#edit-tag').value;

      if (window.SeedManager) {
        await window.SeedManager.updateSeed(seed.id, { title, url, tag });
        if (window.app) {
          await window.app.loadSeeds();
          window.app.ui.showToast('Seed updated', 'success');
        }
      }

      dialog.remove();
    });

    dialog.querySelector('.modal-overlay').addEventListener('click', () => {
      dialog.remove();
    });
  }

  showTagDialog(seed) {
    const dialog = document.createElement('div');
    dialog.className = 'modal';
    dialog.style.display = 'flex';
    dialog.innerHTML = `
      <div class="modal-overlay"></div>
      <div class="modal-content">
        <div class="modal-header">
          <h4>🏷️ Add Tag</h4>
          <button class="modal-close" data-action="close-modal">✕</button>
        </div>
        <div class="modal-body">
          <input type="text" id="tag-input" placeholder="Enter tag..." class="setting-input" style="width:100%;">
          <div style="margin-top:1rem;">
            <p style="color:#9CA3AF;font-size:0.875rem;margin-bottom:0.5rem;">Existing tags:</p>
            <div id="existing-tags" style="display:flex;flex-wrap:wrap;gap:0.5rem;"></div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" data-action="close-modal">Cancel</button>
          <button class="btn-primary" id="save-tag">Save</button>
        </div>
      </div>
    `;

    document.body.appendChild(dialog);

    // Close button handlers
    dialog.querySelectorAll('[data-action="close-modal"]').forEach(btn => {
      btn.addEventListener('click', () => dialog.remove());
    });

    // Show existing tags
    if (window.SeedManager) {
      const tags = window.SeedManager.getTags();
      const tagsContainer = dialog.querySelector('#existing-tags');
      tags.forEach(tag => {
        const tagBtn = document.createElement('button');
        tagBtn.textContent = tag;
        tagBtn.className = 'filter-chip';
        tagBtn.style.cssText = 'cursor:pointer;';
        tagBtn.addEventListener('click', () => {
          dialog.querySelector('#tag-input').value = tag;
        });
        tagsContainer.appendChild(tagBtn);
      });
    }

    dialog.querySelector('#save-tag').addEventListener('click', async () => {
      const tag = dialog.querySelector('#tag-input').value.trim();
      if (tag && window.SeedManager) {
        await window.SeedManager.updateSeed(seed.id, { tag });
        if (window.app) {
          await window.app.loadSeeds();
          window.app.ui.showToast('Tag added', 'success');
        }
      }
      dialog.remove();
    });

    dialog.querySelector('.modal-overlay').addEventListener('click', () => {
      dialog.remove();
    });
  }

  async saveToBlockchain(seed) {
    if (!window.app?.state?.walletAddress) {
      if (window.app?.ui) {
        window.app.ui.showToast('Please connect wallet first', 'error');
      }
      return;
    }

    try {
      // Get active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.id) {
        if (window.app?.ui) {
          window.app.ui.showToast('Please open a webpage', 'error');
        }
        return;
      }

      // Send to blockchain via content script
      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'addBlockchainSeed',
        params: {
          url: seed.url,
          title: seed.title,
          tag: seed.tag || '',
          ipfsHash: '',
          isPrivate: false
        }
      });

      if (response && response.success) {
        if (window.SeedManager) {
          await window.SeedManager.updateSeed(seed.id, { onChain: true });
          await window.app.loadSeeds();
        }
        if (window.app?.ui) {
          window.app.ui.showToast('Saved to blockchain', 'success');
        }
      } else {
        throw new Error(response?.error || 'Failed to save');
      }
    } catch (err) {
      console.error('Blockchain save error:', err);
      if (window.app?.ui) {
        window.app.ui.showToast('Failed to save to blockchain: ' + err.message, 'error');
      }
    }
  }

  async deleteSeed(seed) {
    if (window.SeedManager) {
      await window.SeedManager.deleteSeed(seed.id);
      if (window.app) {
        await window.app.loadSeeds();
        window.app.ui.showToast('Seed deleted', 'success');
      }
    }
  }
}

window.ContextMenu = new ContextMenu();
