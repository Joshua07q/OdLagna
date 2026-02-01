// Import/Export utilities

class ImportExport {
  // Export seeds to file
  static exportToFile(seeds, format = 'json') {
    let data, filename, mimeType;

    if (format === 'json') {
      data = JSON.stringify(seeds, null, 2);
      filename = `odlagna-seeds-${Date.now()}.json`;
      mimeType = 'application/json';
    } else if (format === 'csv') {
      data = this.convertToCSV(seeds);
      filename = `odlagna-seeds-${Date.now()}.csv`;
      mimeType = 'text/csv';
    } else {
      throw new Error('Unsupported format');
    }

    const blob = new Blob([data], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);

    return filename;
  }

  // Convert seeds to CSV
  static convertToCSV(seeds) {
    const headers = ['ID', 'Title', 'URL', 'Tag', 'Timestamp', 'Date', 'On-Chain'];
    const rows = seeds.map(seed => [
      seed.id || '',
      this.escapeCSV(seed.title || ''),
      this.escapeCSV(seed.url || ''),
      this.escapeCSV(seed.tag || ''),
      seed.timestamp || '',
      new Date(seed.timestamp).toISOString(),
      seed.onChain ? 'Yes' : 'No'
    ]);

    return [headers, ...rows]
      .map(row => row.join(','))
      .join('\n');
  }

  // Escape CSV values
  static escapeCSV(value) {
    if (typeof value !== 'string') return value;
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  }

  // Import from file
  static async importFromFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      
      reader.onload = (e) => {
        try {
          const content = e.target.result;
          const extension = file.name.split('.').pop().toLowerCase();
          
          let seeds;
          if (extension === 'json') {
            seeds = JSON.parse(content);
          } else if (extension === 'csv') {
            seeds = this.parseCSV(content);
          } else {
            reject(new Error('Unsupported file format'));
            return;
          }

          resolve(seeds);
        } catch (err) {
          reject(err);
        }
      };

      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsText(file);
    });
  }

  // Parse CSV content
  static parseCSV(content) {
    const lines = content.split('\n').filter(line => line.trim());
    if (lines.length < 2) return [];

    const headers = lines[0].split(',').map(h => h.trim());
    const seeds = [];

    for (let i = 1; i < lines.length; i++) {
      const values = this.parseCSVLine(lines[i]);
      const seed = {};

      headers.forEach((header, index) => {
        const value = values[index] || '';
        
        switch (header.toLowerCase()) {
          case 'id':
            seed.id = value;
            break;
          case 'title':
            seed.title = value;
            break;
          case 'url':
            seed.url = value;
            break;
          case 'tag':
            seed.tag = value;
            break;
          case 'timestamp':
            seed.timestamp = parseInt(value) || Date.now();
            break;
          case 'on-chain':
            seed.onChain = value.toLowerCase() === 'yes';
            break;
        }
      });

      if (seed.url) {
        seeds.push(seed);
      }
    }

    return seeds;
  }

  // Parse CSV line (handles quoted values)
  static parseCSVLine(line) {
    const values = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      const nextChar = line[i + 1];

      if (char === '"') {
        if (inQuotes && nextChar === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        values.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }

    values.push(current.trim());
    return values;
  }

  // Export to clipboard
  static async exportToClipboard(seeds, format = 'json') {
    let data;
    
    if (format === 'json') {
      data = JSON.stringify(seeds, null, 2);
    } else if (format === 'csv') {
      data = this.convertToCSV(seeds);
    } else {
      throw new Error('Unsupported format');
    }

    await navigator.clipboard.writeText(data);
    return data.length;
  }

  // Import from clipboard
  static async importFromClipboard() {
    const text = await navigator.clipboard.readText();
    
    try {
      // Try JSON first
      return JSON.parse(text);
    } catch {
      // Try CSV
      try {
        return this.parseCSV(text);
      } catch {
        throw new Error('Invalid format in clipboard');
      }
    }
  }
}

window.ImportExport = ImportExport;
