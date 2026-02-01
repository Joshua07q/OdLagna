// Export and Backup Service for Od Lagna
// Handles comprehensive export/import of seeds, screenshots, embeddings, and metadata

class ExportBackupService {
  constructor() {
    this.db = window.DatabaseManager;
    this.maxExportTime = 30000; // 30 seconds for 1000 seeds
  }

  /**
   * Export seeds with all associated data to ZIP
   * @param {Object} options - Export options
   * @returns {Promise<Blob>} ZIP file blob
   */
  async exportToZip(options = {}) {
    const startTime = Date.now();
    console.log('[ExportBackup] Starting export with options:', options);

    try {
      // Load JSZip dynamically
      const JSZip = await this.loadJSZip();
      const zip = new JSZip();

      // Get seeds based on filters
      const seeds = await this.getFilteredSeeds(options);
      console.log(`[ExportBackup] Exporting ${seeds.length} seeds`);

      if (seeds.length === 0) {
        throw new Error('No seeds to export');
      }

      // Create metadata
      const metadata = {
        version: '1.0',
        exportDate: new Date().toISOString(),
        seedCount: seeds.length,
        filters: options,
        extension: 'Od Lagna AI Memory',
        format: 'enhanced-backup'
      };

      // Add metadata file
      zip.file('metadata.json', JSON.stringify(metadata, null, 2));

      // Export seeds
      const seedsData = seeds.map(seed => ({
        ...seed,
        // Remove large binary data from main seed file
        screenshot: seed.screenshot ? { id: seed.screenshot.id } : null
      }));
      zip.file('seeds.json', JSON.stringify(seedsData, null, 2));

      // Export screenshots if included
      if (options.includeScreenshots !== false) {
        await this.exportScreenshots(zip, seeds);
      }

      // Export embeddings if included
      if (options.includeEmbeddings !== false) {
        await this.exportEmbeddings(zip, seeds);
      }

      // Export vector index if included
      if (options.includeVectorIndex !== false) {
        await this.exportVectorIndex(zip);
      }

      // Generate ZIP file
      console.log('[ExportBackup] Generating ZIP file...');
      const blob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 }
      });

      const duration = Date.now() - startTime;
      console.log(`[ExportBackup] Export completed in ${duration}ms, size: ${(blob.size / 1024 / 1024).toFixed(2)}MB`);

      if (duration > this.maxExportTime) {
        console.warn(`[ExportBackup] Export took ${duration}ms, exceeding target of ${this.maxExportTime}ms`);
      }

      return blob;
    } catch (error) {
      console.error('[ExportBackup] Export failed:', error);
      throw error;
    }
  }

  /**
   * Get filtered seeds based on export options
   * @param {Object} options
   * @returns {Promise<Array>}
   */
  async getFilteredSeeds(options) {
    let seeds = await this.db.getAllSeeds();

    // Filter by date range
    if (options.startDate || options.endDate) {
      const startTime = options.startDate ? new Date(options.startDate).getTime() : 0;
      const endTime = options.endDate ? new Date(options.endDate).getTime() : Date.now();
      seeds = seeds.filter(s => s.timestamp >= startTime && s.timestamp <= endTime);
    }

    // Filter by domain
    if (options.domains && options.domains.length > 0) {
      seeds = seeds.filter(s => {
        const domain = s.metadata?.domain || new URL(s.url).hostname;
        return options.domains.includes(domain);
      });
    }

    // Filter by content type
    if (options.contentTypes && options.contentTypes.length > 0) {
      seeds = seeds.filter(s => options.contentTypes.includes(s.content?.contentType));
    }

    // Filter by tags
    if (options.tags && options.tags.length > 0) {
      seeds = seeds.filter(s => options.tags.includes(s.tag));
    }

    // Limit number of seeds
    if (options.limit) {
      seeds = seeds.slice(0, options.limit);
    }

    return seeds;
  }

  /**
   * Export screenshots to ZIP
   * @param {JSZip} zip
   * @param {Array} seeds
   */
  async exportScreenshots(zip, seeds) {
    console.log('[ExportBackup] Exporting screenshots...');
    const screenshotsFolder = zip.folder('screenshots');
    let exported = 0;

    for (const seed of seeds) {
      try {
        const screenshot = await this.db.getScreenshot(seed.id);
        if (screenshot) {
          // Store full size screenshot
          if (screenshot.fullSize) {
            screenshotsFolder.file(`${seed.id}_full.blob`, screenshot.fullSize);
          }
          
          // Store thumbnail as base64
          if (screenshot.thumbnail) {
            screenshotsFolder.file(`${seed.id}_thumb.txt`, screenshot.thumbnail);
          }
          
          exported++;
        }
      } catch (error) {
        console.warn(`[ExportBackup] Failed to export screenshot for seed ${seed.id}:`, error);
      }
    }

    console.log(`[ExportBackup] Exported ${exported} screenshots`);
  }

  /**
   * Export embeddings to ZIP
   * @param {JSZip} zip
   * @param {Array} seeds
   */
  async exportEmbeddings(zip, seeds) {
    console.log('[ExportBackup] Exporting embeddings...');
    const embeddingsData = [];

    for (const seed of seeds) {
      try {
        const embedding = await this.db.getEmbedding(seed.id);
        if (embedding) {
          embeddingsData.push({
            seedId: seed.id,
            embedding: embedding
          });
        }
      } catch (error) {
        console.warn(`[ExportBackup] Failed to export embedding for seed ${seed.id}:`, error);
      }
    }

    if (embeddingsData.length > 0) {
      zip.file('embeddings.json', JSON.stringify(embeddingsData, null, 2));
      console.log(`[ExportBackup] Exported ${embeddingsData.length} embeddings`);
    }
  }

  /**
   * Export vector index to ZIP
   * @param {JSZip} zip
   */
  async exportVectorIndex(zip) {
    console.log('[ExportBackup] Exporting vector index...');
    try {
      const vectorIndex = await this.db.getAllVectorIndex();
      if (vectorIndex && vectorIndex.length > 0) {
        zip.file('vector-index.json', JSON.stringify(vectorIndex, null, 2));
        console.log(`[ExportBackup] Exported ${vectorIndex.length} vector index entries`);
      }
    } catch (error) {
      console.warn('[ExportBackup] Failed to export vector index:', error);
    }
  }

  /**
   * Download exported ZIP file
   * @param {Blob} blob
   * @param {string} filename
   */
  downloadZip(blob, filename = null) {
    if (!filename) {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
      filename = `odlagna-backup-${timestamp}.zip`;
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    console.log(`[ExportBackup] Downloaded: ${filename}`);
  }

  /**
   * Import data from ZIP file
   * @param {File} file - ZIP file
   * @param {Object} options - Import options
   * @returns {Promise<Object>} Import results
   */
  async importFromZip(file, options = {}) {
    const startTime = Date.now();
    console.log('[ExportBackup] Starting import from:', file.name);

    try {
      // Load JSZip dynamically
      const JSZip = await this.loadJSZip();
      
      // Read ZIP file
      const zip = await JSZip.loadAsync(file);
      console.log('[ExportBackup] ZIP file loaded, files:', Object.keys(zip.files));

      // Validate ZIP structure
      await this.validateZipStructure(zip);

      // Read metadata
      const metadataFile = zip.file('metadata.json');
      if (!metadataFile) {
        throw new Error('Invalid backup file: missing metadata.json');
      }
      const metadata = JSON.parse(await metadataFile.async('text'));
      console.log('[ExportBackup] Backup metadata:', metadata);

      // Validate compatibility
      this.validateCompatibility(metadata);

      // Read seeds
      const seedsFile = zip.file('seeds.json');
      if (!seedsFile) {
        throw new Error('Invalid backup file: missing seeds.json');
      }
      const seeds = JSON.parse(await seedsFile.async('text'));
      console.log(`[ExportBackup] Found ${seeds.length} seeds to import`);

      // Import data
      const results = {
        imported: 0,
        skipped: 0,
        errors: 0,
        screenshots: 0,
        embeddings: 0,
        vectorIndex: 0
      };

      // Import seeds
      for (const seed of seeds) {
        try {
          const exists = await this.seedExists(seed);
          
          if (exists && options.skipDuplicates) {
            results.skipped++;
            continue;
          }

          // Import seed
          const seedId = await this.db.saveSeed(seed);
          results.imported++;

          // Import screenshot if available
          if (options.includeScreenshots !== false) {
            const imported = await this.importScreenshot(zip, seed.id, seedId);
            if (imported) results.screenshots++;
          }

          // Import embedding if available
          if (options.includeEmbeddings !== false) {
            const imported = await this.importEmbedding(zip, seed.id, seedId);
            if (imported) results.embeddings++;
          }

        } catch (error) {
          console.error(`[ExportBackup] Failed to import seed ${seed.id}:`, error);
          results.errors++;
        }
      }

      // Import vector index
      if (options.includeVectorIndex !== false) {
        results.vectorIndex = await this.importVectorIndex(zip);
      }

      // Rebuild vector index if needed
      if (results.embeddings > 0 && window.VectorSearchService) {
        console.log('[ExportBackup] Rebuilding vector index...');
        await window.VectorSearchService.rebuildIndex();
      }

      const duration = Date.now() - startTime;
      console.log(`[ExportBackup] Import completed in ${duration}ms:`, results);

      return results;
    } catch (error) {
      console.error('[ExportBackup] Import failed:', error);
      throw error;
    }
  }

  /**
   * Validate ZIP structure
   * @param {JSZip} zip
   */
  async validateZipStructure(zip) {
    const requiredFiles = ['metadata.json', 'seeds.json'];
    for (const file of requiredFiles) {
      if (!zip.file(file)) {
        throw new Error(`Invalid backup file: missing ${file}`);
      }
    }
  }

  /**
   * Validate backup compatibility
   * @param {Object} metadata
   */
  validateCompatibility(metadata) {
    if (!metadata.version) {
      throw new Error('Invalid backup: missing version information');
    }

    if (metadata.format !== 'enhanced-backup') {
      throw new Error(`Unsupported backup format: ${metadata.format}`);
    }

    // Check version compatibility (currently only 1.0)
    const [major] = metadata.version.split('.');
    if (major !== '1') {
      throw new Error(`Incompatible backup version: ${metadata.version}`);
    }
  }

  /**
   * Check if seed already exists
   * @param {Object} seed
   * @returns {Promise<boolean>}
   */
  async seedExists(seed) {
    try {
      const existing = await this.db.getAllSeeds();
      return existing.some(s => 
        s.url === seed.url && 
        Math.abs(s.timestamp - seed.timestamp) < 1000 // Within 1 second
      );
    } catch (error) {
      return false;
    }
  }

  /**
   * Import screenshot from ZIP
   * @param {JSZip} zip
   * @param {string} oldSeedId
   * @param {string} newSeedId
   * @returns {Promise<boolean>}
   */
  async importScreenshot(zip, oldSeedId, newSeedId) {
    try {
      const fullFile = zip.file(`screenshots/${oldSeedId}_full.blob`);
      const thumbFile = zip.file(`screenshots/${oldSeedId}_thumb.txt`);

      if (!fullFile && !thumbFile) {
        return false;
      }

      const fullSize = fullFile ? await fullFile.async('blob') : null;
      const thumbnail = thumbFile ? await thumbFile.async('text') : null;

      if (fullSize || thumbnail) {
        await this.db.saveScreenshot(newSeedId, fullSize, thumbnail);
        return true;
      }

      return false;
    } catch (error) {
      console.warn(`[ExportBackup] Failed to import screenshot for seed ${oldSeedId}:`, error);
      return false;
    }
  }

  /**
   * Import embedding from ZIP
   * @param {JSZip} zip
   * @param {string} oldSeedId
   * @param {string} newSeedId
   * @returns {Promise<boolean>}
   */
  async importEmbedding(zip, oldSeedId, newSeedId) {
    try {
      const embeddingsFile = zip.file('embeddings.json');
      if (!embeddingsFile) {
        return false;
      }

      // Parse embeddings file only once and cache it
      if (!this._embeddingsCache) {
        const embeddingsData = JSON.parse(await embeddingsFile.async('text'));
        this._embeddingsCache = new Map(
          embeddingsData.map(e => [e.seedId, e.embedding])
        );
      }

      const embedding = this._embeddingsCache.get(oldSeedId);
      if (embedding) {
        await this.db.saveEmbedding(newSeedId, embedding);
        return true;
      }

      return false;
    } catch (error) {
      console.warn(`[ExportBackup] Failed to import embedding for seed ${oldSeedId}:`, error);
      return false;
    }
  }

  /**
   * Import vector index from ZIP
   * @param {JSZip} zip
   * @returns {Promise<number>}
   */
  async importVectorIndex(zip) {
    try {
      const vectorFile = zip.file('vector-index.json');
      if (!vectorFile) {
        return 0;
      }

      const vectorIndex = JSON.parse(await vectorFile.async('text'));
      let imported = 0;

      for (const entry of vectorIndex) {
        try {
          await this.db.saveVectorIndex(entry);
          imported++;
        } catch (error) {
          console.warn(`[ExportBackup] Failed to import vector index entry:`, error);
        }
      }

      console.log(`[ExportBackup] Imported ${imported} vector index entries`);
      return imported;
    } catch (error) {
      console.warn('[ExportBackup] Failed to import vector index:', error);
      return 0;
    }
  }

  /**
   * Load JSZip library dynamically
   * @returns {Promise<JSZip>}
   */
  async loadJSZip() {
    // Check if JSZip is already loaded
    if (window.JSZip) {
      return window.JSZip;
    }

    // Load from CDN
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
      script.onload = () => {
        if (window.JSZip) {
          console.log('[ExportBackup] JSZip loaded successfully');
          resolve(window.JSZip);
        } else {
          reject(new Error('Failed to load JSZip'));
        }
      };
      script.onerror = () => reject(new Error('Failed to load JSZip from CDN'));
      document.head.appendChild(script);
    });
  }

  /**
   * Get export statistics
   * @returns {Promise<Object>}
   */
  async getExportStats() {
    const seeds = await this.db.getAllSeeds();
    const screenshots = [];
    const embeddings = [];

    for (const seed of seeds) {
      try {
        const screenshot = await this.db.getScreenshot(seed.id);
        if (screenshot) screenshots.push(screenshot);
      } catch (e) {}

      try {
        const embedding = await this.db.getEmbedding(seed.id);
        if (embedding) embeddings.push(embedding);
      } catch (e) {}
    }

    // Calculate approximate sizes
    const seedsSize = JSON.stringify(seeds).length;
    const embeddingsSize = JSON.stringify(embeddings).length;
    let screenshotsSize = 0;
    screenshots.forEach(s => {
      if (s.fullSize) screenshotsSize += s.fullSize.size;
    });

    return {
      totalSeeds: seeds.length,
      totalScreenshots: screenshots.length,
      totalEmbeddings: embeddings.length,
      estimatedSize: {
        seeds: (seedsSize / 1024 / 1024).toFixed(2) + ' MB',
        screenshots: (screenshotsSize / 1024 / 1024).toFixed(2) + ' MB',
        embeddings: (embeddingsSize / 1024 / 1024).toFixed(2) + ' MB',
        total: ((seedsSize + screenshotsSize + embeddingsSize) / 1024 / 1024).toFixed(2) + ' MB'
      }
    };
  }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.ExportBackupService = new ExportBackupService();
} else if (typeof self !== 'undefined') {
  self.ExportBackupService = new ExportBackupService();
}
