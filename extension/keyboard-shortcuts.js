// Keyboard Shortcuts Manager

class KeyboardShortcuts {
  constructor() {
    this.shortcuts = new Map();
    this.enabled = true;
    this.init();
  }

  init() {
    document.addEventListener('keydown', (e) => {
      if (!this.enabled) return;

      const key = this.getKeyCombo(e);
      const handler = this.shortcuts.get(key);

      if (handler) {
        e.preventDefault();
        handler(e);
      }
    });
  }

  // Get key combination string
  getKeyCombo(e) {
    const parts = [];
    if (e.ctrlKey) parts.push('ctrl');
    if (e.altKey) parts.push('alt');
    if (e.shiftKey) parts.push('shift');
    if (e.metaKey) parts.push('meta');
    parts.push(e.key.toLowerCase());
    return parts.join('+');
  }

  // Register a shortcut
  register(keyCombo, handler, description = '') {
    this.shortcuts.set(keyCombo.toLowerCase(), handler);
    return this;
  }

  // Unregister a shortcut
  unregister(keyCombo) {
    this.shortcuts.delete(keyCombo.toLowerCase());
    return this;
  }

  // Enable shortcuts
  enable() {
    this.enabled = true;
  }

  // Disable shortcuts
  disable() {
    this.enabled = false;
  }

  // Get all registered shortcuts
  getAll() {
    return Array.from(this.shortcuts.keys());
  }
}

// Initialize and export
const shortcuts = new KeyboardShortcuts();

// Register default shortcuts
shortcuts
  .register('ctrl+k', () => {
    document.getElementById('seed-search')?.focus();
  }, 'Focus search')
  .register('ctrl+n', () => {
    // Add new seed manually
    console.log('Add new seed');
  }, 'Add new seed')
  .register('ctrl+e', () => {
    document.getElementById('export-seeds')?.click();
  }, 'Export seeds')
  .register('ctrl+s', () => {
    document.getElementById('sync-blockchain')?.click();
  }, 'Sync blockchain')
  .register('escape', () => {
    // Close any open modal
    document.querySelectorAll('.modal').forEach(modal => {
      if (modal.style.display === 'flex') {
        modal.style.display = 'none';
      }
    });
  }, 'Close modal')
  .register('ctrl+/', () => {
    // Show shortcuts help
    showShortcutsHelp();
  }, 'Show shortcuts help');

function showShortcutsHelp() {
  const helpModal = document.createElement('div');
  helpModal.className = 'modal';
  helpModal.style.display = 'flex';
  helpModal.innerHTML = `
    <div class="modal-overlay"></div>
    <div class="modal-content">
      <div class="modal-header">
        <h4>⌨️ Keyboard Shortcuts</h4>
        <button class="modal-close" data-action="close-shortcuts">✕</button>
      </div>
      <div class="modal-body">
        <div style="display:grid;gap:0.75rem;">
          <div style="display:flex;justify-content:space-between;padding:0.5rem;background:rgba(255,255,255,0.03);border-radius:8px;">
            <span>Focus search</span>
            <kbd style="background:rgba(255,255,255,0.1);padding:0.25rem 0.5rem;border-radius:4px;font-family:monospace;">Ctrl+K</kbd>
          </div>
          <div style="display:flex;justify-content:space-between;padding:0.5rem;background:rgba(255,255,255,0.03);border-radius:8px;">
            <span>Export seeds</span>
            <kbd style="background:rgba(255,255,255,0.1);padding:0.25rem 0.5rem;border-radius:4px;font-family:monospace;">Ctrl+E</kbd>
          </div>
          <div style="display:flex;justify-content:space-between;padding:0.5rem;background:rgba(255,255,255,0.03);border-radius:8px;">
            <span>Sync blockchain</span>
            <kbd style="background:rgba(255,255,255,0.1);padding:0.25rem 0.5rem;border-radius:4px;font-family:monospace;">Ctrl+S</kbd>
          </div>
          <div style="display:flex;justify-content:space-between;padding:0.5rem;background:rgba(255,255,255,0.03);border-radius:8px;">
            <span>Close modal</span>
            <kbd style="background:rgba(255,255,255,0.1);padding:0.25rem 0.5rem;border-radius:4px;font-family:monospace;">Esc</kbd>
          </div>
          <div style="display:flex;justify-content:space-between;padding:0.5rem;background:rgba(255,255,255,0.03);border-radius:8px;">
            <span>Show this help</span>
            <kbd style="background:rgba(255,255,255,0.1);padding:0.25rem 0.5rem;border-radius:4px;font-family:monospace;">Ctrl+/</kbd>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(helpModal);

  helpModal.querySelector('[data-action="close-shortcuts"]').addEventListener('click', () => {
    helpModal.remove();
  });

  helpModal.querySelector('.modal-overlay').addEventListener('click', () => {
    helpModal.remove();
  });
}

window.KeyboardShortcuts = shortcuts;
