// Theme Manager - Dark/Light theme support

class ThemeManager {
  constructor() {
    this.currentTheme = 'dark';
    this.themes = {
      dark: {
        '--bg-primary': 'linear-gradient(145deg, #14161d, #0c0e12)',
        '--bg-secondary': 'linear-gradient(145deg, #1a1d26, #14161d)',
        '--bg-tertiary': 'rgba(255, 255, 255, 0.03)',
        '--text-primary': '#E6E7E9',
        '--text-secondary': '#9CA3AF',
        '--text-tertiary': '#6B7280',
        '--border-color': 'rgba(255, 255, 255, 0.08)',
        '--accent-primary': '#2563eb',
        '--accent-secondary': '#1d4ed8',
        '--success': '#10b981',
        '--error': '#ef4444',
        '--warning': '#f59e0b'
      },
      light: {
        '--bg-primary': 'linear-gradient(145deg, #ffffff, #f9fafb)',
        '--bg-secondary': 'linear-gradient(145deg, #f3f4f6, #e5e7eb)',
        '--bg-tertiary': 'rgba(0, 0, 0, 0.03)',
        '--text-primary': '#1f2937',
        '--text-secondary': '#4b5563',
        '--text-tertiary': '#6b7280',
        '--border-color': 'rgba(0, 0, 0, 0.08)',
        '--accent-primary': '#2563eb',
        '--accent-secondary': '#1d4ed8',
        '--success': '#10b981',
        '--error': '#ef4444',
        '--warning': '#f59e0b'
      },
      blue: {
        '--bg-primary': 'linear-gradient(145deg, #1e3a8a, #1e40af)',
        '--bg-secondary': 'linear-gradient(145deg, #1e40af, #2563eb)',
        '--bg-tertiary': 'rgba(255, 255, 255, 0.05)',
        '--text-primary': '#f0f9ff',
        '--text-secondary': '#bfdbfe',
        '--text-tertiary': '#93c5fd',
        '--border-color': 'rgba(255, 255, 255, 0.1)',
        '--accent-primary': '#60a5fa',
        '--accent-secondary': '#3b82f6',
        '--success': '#10b981',
        '--error': '#ef4444',
        '--warning': '#f59e0b'
      },
      purple: {
        '--bg-primary': 'linear-gradient(145deg, #581c87, #6b21a8)',
        '--bg-secondary': 'linear-gradient(145deg, #6b21a8, #7c3aed)',
        '--bg-tertiary': 'rgba(255, 255, 255, 0.05)',
        '--text-primary': '#faf5ff',
        '--text-secondary': '#e9d5ff',
        '--text-tertiary': '#c4b5fd',
        '--border-color': 'rgba(255, 255, 255, 0.1)',
        '--accent-primary': '#a78bfa',
        '--accent-secondary': '#8b5cf6',
        '--success': '#10b981',
        '--error': '#ef4444',
        '--warning': '#f59e0b'
      }
    };
  }

  async init() {
    const stored = await this.getStoredTheme();
    if (stored) {
      this.currentTheme = stored;
    }
    this.applyTheme(this.currentTheme);
  }

  async getStoredTheme() {
    return new Promise((resolve) => {
      chrome.storage.local.get(['odlagnaTheme'], (result) => {
        resolve(result.odlagnaTheme || 'dark');
      });
    });
  }

  async setTheme(themeName) {
    if (!this.themes[themeName]) {
      console.error('Theme not found:', themeName);
      return;
    }

    this.currentTheme = themeName;
    this.applyTheme(themeName);
    
    await chrome.storage.local.set({ odlagnaTheme: themeName });
  }

  applyTheme(themeName) {
    const theme = this.themes[themeName];
    if (!theme) return;

    const root = document.documentElement;
    Object.entries(theme).forEach(([property, value]) => {
      root.style.setProperty(property, value);
    });

    document.body.setAttribute('data-theme', themeName);
  }

  getAvailableThemes() {
    return Object.keys(this.themes);
  }

  getCurrentTheme() {
    return this.currentTheme;
  }
}

window.ThemeManager = new ThemeManager();
