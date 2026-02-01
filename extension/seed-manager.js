// Seed Manager - Advanced seed operations

class SeedManager {
  constructor() {
    this.seeds = [];
    this.tags = new Set();
  }

  // Load seeds from storage
  async loadSeeds() {
    const result = await chrome.storage.local.get(['odlagnaSeeds']);
    this.seeds = result.odlagnaSeeds || [];
    this.updateTags();
    return this.seeds;
  }

  // Save seeds to storage
  async saveSeeds() {
    await chrome.storage.local.set({ odlagnaSeeds: this.seeds });
  }

  // Add a new seed
  async addSeed(seed) {
    const newSeed = {
      id: this.generateId(),
      timestamp: Date.now(),
      ...seed
    };

    this.seeds.unshift(newSeed);
    this.updateTags();
    await this.saveSeeds();
    
    if (window.Analytics) {
      window.Analytics.track('seed_added', { url: seed.url });
    }

    return newSeed;
  }

  // Update a seed
  async updateSeed(id, updates) {
    const index = this.seeds.findIndex(s => s.id === id);
    if (index === -1) return false;

    this.seeds[index] = {
      ...this.seeds[index],
      ...updates,
      updatedAt: Date.now()
    };

    this.updateTags();
    await this.saveSeeds();

    if (window.Analytics) {
      window.Analytics.track('seed_updated', { id });
    }

    return this.seeds[index];
  }

  // Delete a seed
  async deleteSeed(id) {
    const index = this.seeds.findIndex(s => s.id === id);
    if (index === -1) return false;

    this.seeds.splice(index, 1);
    this.updateTags();
    await this.saveSeeds();

    if (window.Analytics) {
      window.Analytics.track('seed_deleted', { id });
    }

    return true;
  }

  // Bulk delete seeds
  async deleteSeeds(ids) {
    this.seeds = this.seeds.filter(s => !ids.includes(s.id));
    this.updateTags();
    await this.saveSeeds();

    if (window.Analytics) {
      window.Analytics.track('seeds_bulk_deleted', { count: ids.length });
    }

    return true;
  }

  // Search seeds
  search(query, options = {}) {
    const lowerQuery = query.toLowerCase();
    let results = this.seeds;

    // Text search
    if (query) {
      results = results.filter(seed =>
        seed.title?.toLowerCase().includes(lowerQuery) ||
        seed.url?.toLowerCase().includes(lowerQuery) ||
        seed.tag?.toLowerCase().includes(lowerQuery)
      );
    }

    // Filter by tag
    if (options.tag) {
      results = results.filter(s => s.tag === options.tag);
    }

    // Filter by date range
    if (options.startDate) {
      results = results.filter(s => s.timestamp >= options.startDate);
    }
    if (options.endDate) {
      results = results.filter(s => s.timestamp <= options.endDate);
    }

    // Filter by on-chain status
    if (options.onChain !== undefined) {
      results = results.filter(s => s.onChain === options.onChain);
    }

    // Sort
    if (options.sortBy) {
      results = this.sortSeeds(results, options.sortBy, options.sortOrder);
    }

    return results;
  }

  // Sort seeds
  sortSeeds(seeds, sortBy, order = 'desc') {
    const sorted = [...seeds];
    
    sorted.sort((a, b) => {
      let aVal = a[sortBy];
      let bVal = b[sortBy];

      if (sortBy === 'timestamp' || sortBy === 'updatedAt') {
        aVal = aVal || 0;
        bVal = bVal || 0;
      } else if (typeof aVal === 'string') {
        aVal = aVal.toLowerCase();
        bVal = bVal.toLowerCase();
      }

      if (order === 'asc') {
        return aVal > bVal ? 1 : -1;
      } else {
        return aVal < bVal ? 1 : -1;
      }
    });

    return sorted;
  }

  // Get seeds by tag
  getSeedsByTag(tag) {
    return this.seeds.filter(s => s.tag === tag);
  }

  // Get all tags
  getTags() {
    return Array.from(this.tags);
  }

  // Update tags set
  updateTags() {
    this.tags.clear();
    this.seeds.forEach(seed => {
      if (seed.tag) {
        this.tags.add(seed.tag);
      }
    });
  }

  // Get statistics
  getStats() {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const week = 7 * day;
    const month = 30 * day;

    return {
      total: this.seeds.length,
      today: this.seeds.filter(s => now - s.timestamp < day).length,
      week: this.seeds.filter(s => now - s.timestamp < week).length,
      month: this.seeds.filter(s => now - s.timestamp < month).length,
      onChain: this.seeds.filter(s => s.onChain).length,
      tags: this.tags.size,
      byTag: this.getStatsByTag()
    };
  }

  // Get statistics by tag
  getStatsByTag() {
    const stats = {};
    this.seeds.forEach(seed => {
      const tag = seed.tag || 'untagged';
      stats[tag] = (stats[tag] || 0) + 1;
    });
    return stats;
  }

  // Export seeds
  exportSeeds(format = 'json') {
    if (format === 'json') {
      return JSON.stringify(this.seeds, null, 2);
    } else if (format === 'csv') {
      return this.exportToCSV();
    }
    return null;
  }

  // Export to CSV
  exportToCSV() {
    const headers = ['ID', 'Title', 'URL', 'Tag', 'Timestamp', 'On-Chain'];
    const rows = this.seeds.map(seed => [
      seed.id,
      seed.title,
      seed.url,
      seed.tag || '',
      new Date(seed.timestamp).toISOString(),
      seed.onChain ? 'Yes' : 'No'
    ]);

    const csv = [headers, ...rows]
      .map(row => row.map(cell => `"${cell}"`).join(','))
      .join('\n');

    return csv;
  }

  // Import seeds
  async importSeeds(data, format = 'json') {
    try {
      let importedSeeds = [];

      if (format === 'json') {
        importedSeeds = JSON.parse(data);
      }

      // Validate and add IDs if missing
      importedSeeds = importedSeeds.map(seed => ({
        id: seed.id || this.generateId(),
        timestamp: seed.timestamp || Date.now(),
        ...seed
      }));

      // Merge with existing seeds (avoid duplicates)
      const existingUrls = new Set(this.seeds.map(s => s.url));
      const newSeeds = importedSeeds.filter(s => !existingUrls.has(s.url));

      this.seeds = [...newSeeds, ...this.seeds];
      this.updateTags();
      await this.saveSeeds();

      if (window.Analytics) {
        window.Analytics.track('seeds_imported', { count: newSeeds.length });
      }

      return {
        success: true,
        imported: newSeeds.length,
        skipped: importedSeeds.length - newSeeds.length
      };
    } catch (err) {
      return {
        success: false,
        error: err.message
      };
    }
  }

  // Generate unique ID
  generateId() {
    return `seed_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Clear all seeds
  async clearAll() {
    this.seeds = [];
    this.tags.clear();
    await this.saveSeeds();

    if (window.Analytics) {
      window.Analytics.track('seeds_cleared');
    }
  }

  // Deduplicate seeds
  async deduplicate() {
    const seen = new Set();
    const unique = [];

    this.seeds.forEach(seed => {
      if (!seen.has(seed.url)) {
        seen.add(seed.url);
        unique.push(seed);
      }
    });

    const removed = this.seeds.length - unique.length;
    this.seeds = unique;
    await this.saveSeeds();

    if (window.Analytics) {
      window.Analytics.track('seeds_deduplicated', { removed });
    }

    return removed;
  }
}

// Export singleton instance
window.SeedManager = new SeedManager();
