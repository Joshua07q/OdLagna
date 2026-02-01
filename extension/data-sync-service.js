// Data Sync Service for Od Lagna
class DataSyncService {
    constructor(blockchainService) {
        this.blockchain = blockchainService;
        this.syncInProgress = false;
        this.lastSync = 0;
        this.syncInterval = 5 * 60 * 1000; // 5 minutes
    }

    // Initialize sync service
    async initialize() {
        await this.loadSyncState();
        this.setupEventListeners();
        if (await this.shouldSync()) {
            await this.syncAll();
        }
    }

    // Load last sync state
    async loadSyncState() {
        return new Promise((resolve) => {
            chrome.storage.local.get(['lastSync', 'syncEnabled'], (result) => {
                this.lastSync = result.lastSync || 0;
                this.syncEnabled = result.syncEnabled !== false;
                resolve();
            });
        });
    }

    // Setup blockchain event listeners
    setupEventListeners() {
        this.blockchain.subscribeToEvents({
            onSeedAdded: this.handleSeedAdded.bind(this),
            onSeedDeleted: this.handleSeedDeleted.bind(this),
            onSeedUpdated: this.handleSeedUpdated.bind(this),
            onPrivacyToggled: this.handlePrivacyToggled.bind(this)
        });
    }

    // Check if sync is needed
    async shouldSync() {
        if (!this.syncEnabled) return false;
        if (this.syncInProgress) return false;
        if (!await this.blockchain.isConnected()) return false;
        return Date.now() - this.lastSync > this.syncInterval;
    }

    // Sync all data
    async syncAll() {
        if (this.syncInProgress) return;
        this.syncInProgress = true;

        try {
            // Get local seeds
            const localSeeds = await this.getLocalSeeds();
            
            // Get blockchain seeds
            const chainSeeds = await this.getBlockchainSeeds();

            // Merge seeds
            await this.mergeSeeds(localSeeds, chainSeeds);

            // Update last sync time
            this.lastSync = Date.now();
            chrome.storage.local.set({ lastSync: this.lastSync });
        } catch (error) {
            console.error('Sync error:', error);
        } finally {
            this.syncInProgress = false;
        }
    }

    // Get all local seeds
    async getLocalSeeds() {
        return new Promise((resolve) => {
            chrome.storage.local.get(['odlagnaSeeds'], (result) => {
                resolve(result.odlagnaSeeds || []);
            });
        });
    }

    // Get all blockchain seeds
    async getBlockchainSeeds() {
        const count = await this.blockchain.getUserSeedCount();
        const pageSize = 100;
        const seeds = [];

        for (let i = 0; i * pageSize < count; i++) {
            const page = await this.blockchain.getMySeeds(i, pageSize);
            seeds.push(...page);
            if (page.length < pageSize) break;
        }

        return seeds;
    }

    // Merge local and blockchain seeds
    async mergeSeeds(localSeeds, chainSeeds) {
        const mergedSeeds = new Map();

        // Add chain seeds to map
        chainSeeds.forEach(seed => {
            if (seed.exists) {
                mergedSeeds.set(seed.url, {
                    ...seed,
                    synced: true
                });
            }
        });

        // Merge local seeds
        for (const seed of localSeeds) {
            if (!mergedSeeds.has(seed.url)) {
                // New local seed, add to blockchain
                if (this.syncEnabled) {
                    try {
                        await this.blockchain.addSeed(
                            seed.url,
                            seed.title,
                            seed.tag || '',
                            seed.ipfsHash || '',
                            seed.isPrivate || false
                        );
                        seed.synced = true;
                    } catch (error) {
                        console.error('Error syncing seed:', error);
                        seed.synced = false;
                    }
                }
                mergedSeeds.set(seed.url, seed);
            }
        }

        // Save merged seeds locally
        const finalSeeds = Array.from(mergedSeeds.values());
        chrome.storage.local.set({ odlagnaSeeds: finalSeeds });
    }

    // Handle blockchain events
    async handleSeedAdded(event) {
        const seeds = await this.getLocalSeeds();
        const seed = event.returnValues;
        
        if (!seeds.find(s => s.url === seed.url)) {
            seeds.push({
                url: seed.url,
                title: seed.title,
                tag: seed.tag,
                timestamp: parseInt(seed.timestamp),
                synced: true,
                isPrivate: seed.isPrivate
            });
            chrome.storage.local.set({ odlagnaSeeds: seeds });
        }
    }

    async handleSeedDeleted(event) {
        const seeds = await this.getLocalSeeds();
        const seedId = event.returnValues.seedId;
        const filtered = seeds.filter(s => s.id !== seedId);
        chrome.storage.local.set({ odlagnaSeeds: filtered });
    }

    async handleSeedUpdated(event) {
        await this.syncAll(); // Full sync on update for simplicity
    }

    async handlePrivacyToggled(event) {
        const seeds = await this.getLocalSeeds();
        const seedId = event.returnValues.seedId;
        const isPrivate = event.returnValues.isPrivate;
        
        const updated = seeds.map(seed => {
            if (seed.id === seedId) {
                return { ...seed, isPrivate };
            }
            return seed;
        });
        
        chrome.storage.local.set({ odlagnaSeeds: updated });
    }

    // Enable/disable sync
    async setSyncEnabled(enabled) {
        this.syncEnabled = enabled;
        chrome.storage.local.set({ syncEnabled: enabled });
        if (enabled) {
            await this.syncAll();
        }
    }

    // Get sync status
    getSyncStatus() {
        return {
            enabled: this.syncEnabled,
            inProgress: this.syncInProgress,
            lastSync: this.lastSync
        };
    }
}

window.DataSyncService = DataSyncService;