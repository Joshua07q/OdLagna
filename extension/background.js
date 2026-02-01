// Copied background script into extension folder
const GOOGLE_API_KEY = '';

// Import services
importScripts('service-diagnostics.js', 'ai-service.js', 'database.js', 'screenshot-service.js', 'content-extractor.js', 'embedding-service.js', 'vector-search-service.js', 'offline-sync-service.js', 'privacy-service.js', 'performance-service.js', 'storage-service.js', 'blockchain-config-service.js', 'network-switcher-service.js', 'connection-validator.js', 'contract-address-detector.js', 'activity-capture-service.js', 'behavioral-analysis-service.js', 'intent-inference-service.js', 'topic-extraction-service.js', 'summary-generation-service.js', 'automatic-summary-service.js');

// Initialize services
let aiService = null;
let contentExtractor = null;
let screenshotService = null;
let embeddingService = null;
let vectorSearchService = null;
let offlineSyncService = null;
let privacyService = null;
let performanceService = null;
let storageService = null;
let activityCaptureService = null;
let behavioralAnalysisService = null;
let intentInferenceService = null;
let topicExtractionService = null;
let summaryGenerationService = null;
let automaticSummaryService = null;

// Initialize on startup
chrome.runtime.onStartup.addListener(async () => {
  console.log('[Background] Extension starting up...');
  initializeServices();
});

chrome.runtime.onInstalled.addListener(async () => {
  console.log('Od Lagna extension (extension folder) installed!');
  chrome.storage.local.set({ odlagnaSeeds: [], suggestions: [], searchHistory: [] });
  initializeServices();
});

async function initializeServices() {
  const globalScope = self;
  const diagnostics = globalScope.ServiceDiagnostics;
  
  console.log('[Background] 🚀 Starting service initialization...');
  
  // Register all services for tracking
  diagnostics.registerService('Database');
  diagnostics.registerService('AIService');
  diagnostics.registerService('ContentExtractor');
  diagnostics.registerService('ScreenshotService');
  diagnostics.registerService('EmbeddingService');
  diagnostics.registerService('VectorSearchService');
  diagnostics.registerService('PrivacyService');
  diagnostics.registerService('PerformanceService');
  diagnostics.registerService('StorageService');
  diagnostics.registerService('OfflineSyncService');
  diagnostics.registerService('ActivityCaptureService');
  
  try {
    // 1. Initialize Database (required by most services)
    diagnostics.startInit('Database');
    try {
      if (!globalScope.DatabaseManager) {
        throw new Error('DatabaseManager not found in global scope');
      }
      
      // Ensure database is connected
      await globalScope.DatabaseManager.init();
      diagnostics.completeInit('Database', { 
        dbName: globalScope.DatabaseManager.dbName,
        version: globalScope.DatabaseManager.version 
      });
    } catch (err) {
      diagnostics.failInit('Database', err, 
        'Database is required for most features. Check IndexedDB availability.');
      throw err; // Database is critical, stop initialization
    }
    
    // 2. Initialize AIService
    diagnostics.startInit('AIService');
    diagnostics.addDependency('AIService', 'None');
    try {
      aiService = globalScope.AIService || new AIService();
      diagnostics.completeInit('AIService', { 
        hasGemini: aiService.capabilities?.gemini || false,
        hasChromeAI: aiService.capabilities?.summarizer || false
      });
    } catch (err) {
      diagnostics.failInit('AIService', err, 
        'AI features will be unavailable. Check API key in settings.');
      // Non-critical, continue
    }
    
    // 3. Initialize ContentExtractor
    diagnostics.startInit('ContentExtractor');
    diagnostics.addDependency('ContentExtractor', 'AIService');
    try {
      contentExtractor = new ContentExtractor(aiService);
      diagnostics.completeInit('ContentExtractor');
    } catch (err) {
      diagnostics.failInit('ContentExtractor', err, 
        'Content extraction will be limited. Some features may not work.');
    }
    
    // 4. Initialize ScreenshotService
    diagnostics.startInit('ScreenshotService');
    diagnostics.addDependency('ScreenshotService', 'Database');
    try {
      screenshotService = new ScreenshotService(globalScope.DatabaseManager);
      diagnostics.completeInit('ScreenshotService');
    } catch (err) {
      diagnostics.failInit('ScreenshotService', err, 
        'Screenshot capture will be unavailable.');
    }
    
    // 5. Initialize EmbeddingService
    diagnostics.startInit('EmbeddingService');
    try {
      embeddingService = globalScope.EmbeddingService || new EmbeddingService();
      diagnostics.completeInit('EmbeddingService', {
        hasGemini: embeddingService.capabilities?.gemini || false,
        hasChromeAI: embeddingService.capabilities?.chromeAI || false
      });
    } catch (err) {
      diagnostics.failInit('EmbeddingService', err, 
        'Semantic search will be unavailable. Check API key or enable Chrome AI.');
    }
    
    // 6. Initialize VectorSearchService
    diagnostics.startInit('VectorSearchService');
    diagnostics.addDependency('VectorSearchService', 'Database');
    diagnostics.addDependency('VectorSearchService', 'EmbeddingService');
    try {
      vectorSearchService = globalScope.VectorSearchService || new VectorSearchService();
      diagnostics.completeInit('VectorSearchService');
    } catch (err) {
      diagnostics.failInit('VectorSearchService', err, 
        'Vector search will be unavailable.');
    }
    
    // 7. Initialize PrivacyService
    diagnostics.startInit('PrivacyService');
    diagnostics.addDependency('PrivacyService', 'Database');
    try {
      if (!globalScope.DatabaseManager) {
        throw new Error('Database not initialized');
      }
      privacyService = new PrivacyService(globalScope.DatabaseManager);
      await privacyService.init();
      diagnostics.completeInit('PrivacyService', {
        autoCleanup: privacyService.settings?.autoCleanup || false,
        retentionDays: privacyService.settings?.dataRetentionDays || 0
      });
    } catch (err) {
      diagnostics.failInit('PrivacyService', err, 
        'Privacy controls will use defaults. Settings may not persist.');
    }
    
    // 8. Initialize PerformanceService
    diagnostics.startInit('PerformanceService');
    diagnostics.addDependency('PerformanceService', 'Database');
    try {
      if (!globalScope.DatabaseManager) {
        throw new Error('Database not initialized');
      }
      performanceService = new PerformanceService(globalScope.DatabaseManager);
      await performanceService.init();
      diagnostics.completeInit('PerformanceService');
    } catch (err) {
      diagnostics.failInit('PerformanceService', err, 
        'Performance monitoring will be limited. Web Workers may not be available.');
    }
    
    // 9. Initialize StorageService
    diagnostics.startInit('StorageService');
    diagnostics.addDependency('StorageService', 'Database');
    diagnostics.addDependency('StorageService', 'ScreenshotService');
    try {
      if (!globalScope.DatabaseManager) {
        throw new Error('Database not initialized');
      }
      storageService = new StorageService(globalScope.DatabaseManager, screenshotService);
      await storageService.init();
      diagnostics.completeInit('StorageService', {
        monitoring: storageService.monitoring || false
      });
    } catch (err) {
      diagnostics.failInit('StorageService', err, 
        'Storage monitoring will be unavailable. Stats may not update.');
    }
    
    // 10. Initialize OfflineSyncService
    diagnostics.startInit('OfflineSyncService');
    diagnostics.addDependency('OfflineSyncService', 'Database');
    try {
      offlineSyncService = globalScope.OfflineSyncService;
      if (offlineSyncService) {
        if (!globalScope.DatabaseManager) {
          throw new Error('Database not initialized');
        }
        // Note: BlockchainService and IPFSService need to be loaded in popup context
        await offlineSyncService.initialize(globalScope.DatabaseManager, null, null);
        diagnostics.completeInit('OfflineSyncService', {
          queueSize: offlineSyncService.queue?.length || 0
        });
      } else {
        throw new Error('OfflineSyncService not found');
      }
    } catch (err) {
      diagnostics.failInit('OfflineSyncService', err, 
        'Offline sync will be unavailable. Blockchain uploads may fail when offline.');
    }
    
    // 10.1 Initialize ActivityCaptureService
    diagnostics.startInit('ActivityCaptureService');
    try {
      activityCaptureService = new ActivityCaptureService();
      diagnostics.completeInit('ActivityCaptureService', {
        tracking: false
      });
      console.log('[Background] ✅ ActivityCaptureService initialized');
    } catch (err) {
      diagnostics.failInit('ActivityCaptureService', err, 
        'Activity tracking will be unavailable. Contextual summaries will not be generated.');
    }
    
    // 10.2 Initialize BehavioralAnalysisService
    diagnostics.registerService('BehavioralAnalysisService');
    diagnostics.startInit('BehavioralAnalysisService');
    try {
      behavioralAnalysisService = new BehavioralAnalysisService();
      diagnostics.completeInit('BehavioralAnalysisService');
      console.log('[Background] ✅ BehavioralAnalysisService initialized');
    } catch (err) {
      diagnostics.failInit('BehavioralAnalysisService', err, 
        'Behavioral analysis will be unavailable.');
    }
    
    // 10.3 Initialize IntentInferenceService
    diagnostics.registerService('IntentInferenceService');
    diagnostics.startInit('IntentInferenceService');
    try {
      intentInferenceService = new IntentInferenceService();
      diagnostics.completeInit('IntentInferenceService');
      console.log('[Background] ✅ IntentInferenceService initialized');
    } catch (err) {
      diagnostics.failInit('IntentInferenceService', err, 
        'Intent inference will be unavailable.');
    }
    
    // 10.4 Initialize TopicExtractionService
    diagnostics.registerService('TopicExtractionService');
    diagnostics.startInit('TopicExtractionService');
    diagnostics.addDependency('TopicExtractionService', 'AIService');
    try {
      topicExtractionService = new TopicExtractionService(aiService);
      diagnostics.completeInit('TopicExtractionService');
      console.log('[Background] ✅ TopicExtractionService initialized');
    } catch (err) {
      diagnostics.failInit('TopicExtractionService', err, 
        'Topic extraction will be unavailable.');
    }
    
    // 10.5 Initialize SummaryGenerationService
    diagnostics.registerService('SummaryGenerationService');
    diagnostics.startInit('SummaryGenerationService');
    diagnostics.addDependency('SummaryGenerationService', 'AIService');
    try {
      summaryGenerationService = new SummaryGenerationService(aiService);
      diagnostics.completeInit('SummaryGenerationService');
      console.log('[Background] ✅ SummaryGenerationService initialized');
    } catch (err) {
      diagnostics.failInit('SummaryGenerationService', err, 
        'Summary generation will be unavailable.');
    }
    
    // 10.6 Initialize AutomaticSummaryService
    diagnostics.registerService('AutomaticSummaryService');
    diagnostics.startInit('AutomaticSummaryService');
    diagnostics.addDependency('AutomaticSummaryService', 'ActivityCaptureService');
    diagnostics.addDependency('AutomaticSummaryService', 'BehavioralAnalysisService');
    diagnostics.addDependency('AutomaticSummaryService', 'IntentInferenceService');
    diagnostics.addDependency('AutomaticSummaryService', 'TopicExtractionService');
    diagnostics.addDependency('AutomaticSummaryService', 'SummaryGenerationService');
    try {
      automaticSummaryService = new AutomaticSummaryService();
      automaticSummaryService.initialize({
        activityCaptureService,
        behavioralAnalysisService,
        intentInferenceService,
        topicExtractionService,
        summaryGenerationService,
        databaseManager: globalScope.DatabaseManager
      });
      diagnostics.completeInit('AutomaticSummaryService', {
        inactivityTimeout: automaticSummaryService.inactivityTimeout,
        queueLength: 0
      });
      console.log('[Background] ✅ AutomaticSummaryService initialized');
    } catch (err) {
      diagnostics.failInit('AutomaticSummaryService', err, 
        'Automatic summary generation will be unavailable.');
    }
    
    // 11. Initialize Blockchain Services
    diagnostics.registerService('BlockchainConfigService');
    diagnostics.registerService('NetworkSwitcherService');
    diagnostics.registerService('ConnectionValidator');
    diagnostics.registerService('BlockchainConnection');
    
    diagnostics.startInit('BlockchainConfigService');
    try {
      globalScope.blockchainConfigService = new BlockchainConfigService();
      await globalScope.blockchainConfigService.loadConfig();
      diagnostics.completeInit('BlockchainConfigService', {
        activeNetwork: globalScope.blockchainConfigService.config.activeNetwork,
        autoSwitch: globalScope.blockchainConfigService.config.autoSwitch,
        contractAddress: globalScope.blockchainConfigService.config.contractAddress || 'Not configured'
      });
    } catch (err) {
      diagnostics.failInit('BlockchainConfigService', err, 
        'Blockchain configuration will use defaults. Settings may not persist.');
    }
    
    diagnostics.startInit('NetworkSwitcherService');
    diagnostics.addDependency('NetworkSwitcherService', 'BlockchainConfigService');
    try {
      if (!globalScope.blockchainConfigService) {
        throw new Error('BlockchainConfigService not initialized');
      }
      globalScope.networkSwitcherService = new NetworkSwitcherService(globalScope.blockchainConfigService);
      diagnostics.completeInit('NetworkSwitcherService');
    } catch (err) {
      diagnostics.failInit('NetworkSwitcherService', err, 
        'Network switching will be unavailable. Manual MetaMask configuration required.');
    }
    
    diagnostics.startInit('ConnectionValidator');
    diagnostics.addDependency('ConnectionValidator', 'BlockchainConfigService');
    try {
      if (!globalScope.blockchainConfigService) {
        throw new Error('BlockchainConfigService not initialized');
      }
      globalScope.connectionValidator = new ConnectionValidator(globalScope.blockchainConfigService);
      diagnostics.completeInit('ConnectionValidator');
    } catch (err) {
      diagnostics.failInit('ConnectionValidator', err, 
        'Connection validation will be unavailable. Blockchain errors may not be detected.');
    }
    
    // 11.1 Initialize Contract Address Detector
    // Requirement 2.1, 2.2, 2.4, 2.5: Auto-detect contract addresses
    diagnostics.registerService('ContractAddressDetector');
    diagnostics.startInit('ContractAddressDetector');
    diagnostics.addDependency('ContractAddressDetector', 'BlockchainConfigService');
    try {
      if (!globalScope.blockchainConfigService) {
        throw new Error('BlockchainConfigService not initialized');
      }
      globalScope.contractAddressDetector = new ContractAddressDetector(globalScope.blockchainConfigService);
      
      // Attempt auto-detection of contract address
      console.log('[Background] 🔍 Attempting contract address auto-detection...');
      const detectionResult = await globalScope.contractAddressDetector.detectContractAddress();
      
      if (detectionResult.success) {
        console.log('[Background] ✅ Contract address detected:', detectionResult.address);
        diagnostics.completeInit('ContractAddressDetector', {
          address: detectionResult.address,
          source: detectionResult.source
        });
      } else {
        console.log('[Background] ℹ️  Contract address not found, manual input required');
        diagnostics.completeInit('ContractAddressDetector', {
          address: 'Not configured',
          requiresManualInput: true
        });
      }
    } catch (err) {
      diagnostics.failInit('ContractAddressDetector', err, 
        'Contract address auto-detection failed. Manual input required.');
    }
    
    // 11.2 Automatic Hardhat Detection and Auto-Switch
    // Requirement 1.1: Check if Hardhat node is running at localhost:8545
    diagnostics.startInit('BlockchainConnection');
    diagnostics.addDependency('BlockchainConnection', 'BlockchainConfigService');
    diagnostics.addDependency('BlockchainConnection', 'NetworkSwitcherService');
    diagnostics.addDependency('BlockchainConnection', 'ConnectionValidator');
    
    try {
      if (!globalScope.blockchainConfigService || !globalScope.networkSwitcherService || !globalScope.connectionValidator) {
        throw new Error('Required blockchain services not initialized');
      }
      
      console.log('[Background] 🔍 Detecting Hardhat node...');
      const hardhatDetected = await globalScope.blockchainConfigService.detectHardhatNode();
      
      if (hardhatDetected) {
        console.log('[Background] ✅ Hardhat node detected at localhost:8545');
        
        // Requirement 1.1: Implement auto-switch logic if enabled
        const autoSwitch = globalScope.blockchainConfigService.config.autoSwitch;
        
        if (autoSwitch) {
          console.log('[Background] 🔄 Auto-switch enabled, attempting to switch to Hardhat network...');
          
          // Wait a bit for extension to fully load before attempting network switch
          setTimeout(async () => {
            try {
              const switchResult = await globalScope.networkSwitcherService.switchToHardhat();
              
              if (switchResult.success) {
                console.log('[Background] ✅ Successfully switched to Hardhat network');
              } else {
                console.warn('[Background] ⚠️  Auto-switch failed:', switchResult.error);
                console.log('[Background] 💡 Manual switch instructions:', switchResult.manualInstructions);
              }
            } catch (switchErr) {
              console.error('[Background] ❌ Auto-switch error:', switchErr);
            }
          }, 2000); // Wait 2 seconds for extension to be ready
        } else {
          console.log('[Background] ℹ️  Auto-switch disabled, skipping network switch');
        }
        
        diagnostics.completeInit('BlockchainConnection', {
          hardhatDetected: true,
          autoSwitch: autoSwitch,
          activeNetwork: globalScope.blockchainConfigService.config.activeNetwork
        });
      } else {
        console.log('[Background] ℹ️  Hardhat node not detected');
        diagnostics.completeInit('BlockchainConnection', {
          hardhatDetected: false,
          message: 'Hardhat node not running. Start with: npx hardhat node'
        });
      }
    } catch (err) {
      diagnostics.failInit('BlockchainConnection', err, 
        'Hardhat detection failed. Blockchain features may require manual configuration.');
    }
    
    // 12. Build vector search index
    console.log('[Background] Building vector search index...');
    try {
      if (vectorSearchService && diagnostics.isInitialized('VectorSearchService')) {
        await vectorSearchService.buildIndex();
        console.log('[Background] ✅ Vector search index built');
      } else {
        console.warn('[Background] ⚠️  Skipping vector index build - service not initialized');
      }
    } catch (err) {
      console.error('[Background] ❌ Failed to build vector index:', err);
    }
    
    // Print diagnostic summary
    diagnostics.printSummary();
    
    // Check overall health
    const health = diagnostics.checkHealth();
    if (health.healthy) {
      console.log('[Background] ✅ All services initialized successfully');
    } else {
      console.warn(`[Background] ⚠️  ${health.message}`);
      console.warn('[Background] Extension will run in degraded mode');
    }
    
  } catch (err) {
    console.error('[Background] ❌ Critical initialization failure:', err);
    diagnostics.printSummary();
  }
}

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.active && tab.url && /^https?:/.test(tab.url)) {
    // Check privacy settings before capturing
    if (privacyService && !privacyService.shouldCaptureUrl(tab.url)) {
      console.log('[Background] Skipping capture due to privacy settings:', tab.url);
      return;
    }
    
    console.log('[Background] Page loaded, starting enhanced seed capture:', tab.url);
    
    // Create enhanced seed with processing status
    const seedId = `seed_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const seed = { 
      id: seedId,
      url: tab.url, 
      title: tab.title || tab.url, 
      timestamp: Date.now(),
      processing: {
        screenshot: 'pending',
        content: 'pending',
        embedding: 'pending'
      }
    };
    
    // Save initial seed to storage
    chrome.storage.local.get(['odlagnaSeeds'], async (result) => {
      const seeds = result.odlagnaSeeds || [];
      seeds.unshift(seed);
      chrome.storage.local.set({ odlagnaSeeds: seeds.slice(0,100) });
      
      // Notify popup to update UI
      chrome.runtime.sendMessage({ 
        type: 'SEED_PROCESSING_UPDATE', 
        seedId, 
        status: 'started' 
      }).catch(() => {});
    });

    // Start parallel processing (non-blocking)
    processEnhancedSeed(tabId, seedId, tab.url, tab.title).catch(err => {
      console.error('[Background] Enhanced seed processing failed:', err);
    });
  }
});

/**
 * Tab close event listener
 * Requirement 6.1: Listen for tab removal events, trigger summary generation on close
 */
chrome.tabs.onRemoved.addListener(async (tabId, removeInfo) => {
  console.log('[Background] Tab removed:', tabId);
  
  if (automaticSummaryService) {
    try {
      await automaticSummaryService.handleTabClose(tabId);
    } catch (err) {
      console.error('[Background] Failed to handle tab close:', err);
    }
  }
});

/**
 * Browser shutdown listener
 * Requirement 6.1: Handle browser shutdown gracefully
 */
chrome.runtime.onSuspend.addListener(async () => {
  console.log('[Background] Browser suspending, finalizing activities');
  
  if (automaticSummaryService) {
    try {
      await automaticSummaryService.handleBrowserShutdown();
    } catch (err) {
      console.error('[Background] Failed to handle browser shutdown:', err);
    }
  }
});

chrome.runtime.onMessage.addListener(async (msg, sender, respond) => {
  if (msg.type === 'ODLAGNA_SAVE_SEED_TO_CHAIN') {
    console.log('Would save to chain:', msg.seed, 'from', msg.wallet);
  }

  if (msg.type === 'EXTRACT_CONTENT') {
    handleExtractContent(msg, sender).then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true; // Keep channel open
  }

  if (msg.type === 'QUEUE_BLOCKCHAIN_UPLOAD') {
    handleQueueBlockchainUpload(msg).then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  if (msg.type === 'GET_SYNC_STATUS') {
    handleGetSyncStatus().then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  if (msg.type === 'RETRY_FAILED_SYNCS') {
    handleRetryFailedSyncs().then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  if (msg.type === 'GET_PRIVACY_SETTINGS') {
    handleGetPrivacySettings().then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  if (msg.type === 'UPDATE_PRIVACY_SETTINGS') {
    handleUpdatePrivacySettings(msg).then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  if (msg.type === 'CLEAR_ALL_DATA') {
    handleClearAllData().then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  if (msg.type === 'GET_STORAGE_STATS') {
    handleGetStorageStats().then(respond).catch(err => {
      console.error('[Background] GET_STORAGE_STATS error:', err);
      respond({ 
        success: false, 
        error: err.message,
        stats: {
          usage: 0,
          quota: 0,
          percentage: 0,
          percentageFormatted: '0%',
          usageFormatted: '0 Bytes',
          quotaFormatted: '0 Bytes',
          availableFormatted: '0 Bytes',
          seeds: 0,
          screenshots: 0,
          embeddings: 0
        }
      });
    });
    return true;
  }

  if (msg.type === 'GET_SERVICE_DIAGNOSTICS') {
    handleGetServiceDiagnostics().then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  if (msg.type === 'MANUAL_CLEANUP') {
    handleManualCleanup(msg).then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  if (msg.type === 'GET_PERFORMANCE_METRICS') {
    handleGetPerformanceMetrics().then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  // Blockchain Settings Handlers
  if (msg.type === 'GET_BLOCKCHAIN_CONFIG') {
    handleGetBlockchainConfig().then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  if (msg.type === 'VALIDATE_BLOCKCHAIN_CONNECTION') {
    handleValidateBlockchainConnection().then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  if (msg.type === 'SWITCH_TO_HARDHAT') {
    handleSwitchToHardhat().then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  if (msg.type === 'SET_CONTRACT_ADDRESS') {
    handleSetContractAddress(msg).then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  if (msg.type === 'SET_ACTIVE_NETWORK') {
    handleSetActiveNetwork(msg).then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  if (msg.type === 'SET_AUTO_SWITCH') {
    handleSetAutoSwitch(msg).then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }

  if (msg.type === 'VALIDATE_CONNECTION_BEFORE_OPERATION') {
    handleValidateConnectionBeforeOperation().then(respond).catch(err => {
      respond({ success: false, error: err.message });
    });
    return true;
  }
});

/**
 * Process enhanced seed with screenshot, content extraction, and embeddings
 */
async function processEnhancedSeed(tabId, seedId, url, title) {
  try {
    console.log('[Background] Processing enhanced seed:', seedId);

    // Initialize services if needed
    if (!contentExtractor || !screenshotService || !embeddingService) {
      await initializeServices();
    }

    // Step 1: Capture screenshot (fast, do first)
    let screenshotData = null;
    try {
      console.log('[Background] Capturing screenshot...');
      screenshotData = await screenshotService.captureTab(tabId);
      
      // Update processing status
      updateSeedProcessingStatus(seedId, 'screenshot', 'complete');
      console.log('[Background] Screenshot captured');
    } catch (err) {
      console.error('[Background] Screenshot capture failed:', err);
      updateSeedProcessingStatus(seedId, 'screenshot', 'failed');
    }

    // Step 2: Extract content (slower, but needed for embeddings)
    let extractedContent = null;
    try {
      console.log('[Background] Extracting content...');
      extractedContent = await contentExtractor.processContent(tabId, url);
      
      // Update processing status
      updateSeedProcessingStatus(seedId, 'content', 'complete');
      console.log('[Background] Content extracted');
    } catch (err) {
      console.error('[Background] Content extraction failed:', err);
      updateSeedProcessingStatus(seedId, 'content', 'failed');
    }

    // Step 3: Generate embeddings (slowest, do last)
    let embeddings = null;
    if (extractedContent && embeddingService) {
      try {
        console.log('[Background] Generating embeddings...');
        
        // Combine title and content for embedding
        const textToEmbed = `${title}\n\n${extractedContent.summary || extractedContent.text.substring(0, 500)}`;
        embeddings = await embeddingService.generateEmbedding(textToEmbed);
        
        // Save embedding to database
        if (embeddings && self.DatabaseManager) {
          await self.DatabaseManager.saveEmbedding(seedId, embeddings);
          
          // Add to vector search index
          if (vectorSearchService) {
            await vectorSearchService.indexSeed({
              id: seedId,
              url,
              title,
              content: extractedContent
            }, embeddings);
          }
        }
        
        // Update processing status
        updateSeedProcessingStatus(seedId, 'embedding', 'complete');
        console.log('[Background] Embeddings generated');
      } catch (err) {
        console.error('[Background] Embedding generation failed:', err);
        updateSeedProcessingStatus(seedId, 'embedding', 'failed');
      }
    }

    // Step 4: Create enhanced seed and save to database
    const enhancedSeed = {
      id: seedId,
      url,
      title,
      timestamp: Date.now(),
      tag: '',
      screenshot: screenshotData ? {
        id: screenshotData.id,
        thumbnail: screenshotData.thumbnail,
        fullSize: screenshotData.dataUrl,
        ipfsHash: screenshotData.ipfsHash
      } : null,
      content: extractedContent ? {
        text: extractedContent.text,
        summary: extractedContent.summary,
        entities: extractedContent.entities,
        contentType: extractedContent.contentType,
        wordCount: extractedContent.wordCount
      } : null,
      metadata: extractedContent ? extractedContent.metadata : {
        domain: new URL(url).hostname
      },
      media: extractedContent ? extractedContent.media : [],
      embeddings: embeddings ? {
        combined: embeddings
      } : null,
      interactions: {
        viewCount: 1,
        lastViewed: Date.now(),
        timeSpent: 0,
        scrollDepth: 0
      },
      processing: {
        screenshot: screenshotData ? 'complete' : 'failed',
        content: extractedContent ? 'complete' : 'failed',
        embedding: embeddings ? 'complete' : 'failed'
      }
    };

    // Save to database
    if (self.DatabaseManager) {
      await self.DatabaseManager.saveSeed(enhancedSeed);
      console.log('[Background] Enhanced seed saved to database:', seedId);
    }

    // Update chrome.storage with enhanced seed
    chrome.storage.local.get(['odlagnaSeeds'], (result) => {
      const seeds = result.odlagnaSeeds || [];
      const index = seeds.findIndex(s => s.id === seedId);
      
      if (index !== -1) {
        seeds[index] = enhancedSeed;
        chrome.storage.local.set({ odlagnaSeeds: seeds });
      }
    });

    // Queue blockchain upload if enabled
    chrome.storage.local.get(['odlagnaBlockchain', 'odlagnaWallet'], async (result) => {
      if (result.odlagnaBlockchain && result.odlagnaWallet && offlineSyncService) {
        try {
          await offlineSyncService.queueUpload('seed', {
            seedId: enhancedSeed.id,
            url: enhancedSeed.url,
            title: enhancedSeed.title,
            tag: enhancedSeed.tag || '',
            ipfsHash: enhancedSeed.screenshot?.ipfsHash || '',
            isPrivate: enhancedSeed.isPrivate || false
          });
          console.log('[Background] Seed queued for blockchain upload');
        } catch (err) {
          console.error('[Background] Failed to queue blockchain upload:', err);
        }
      }
    });

    // Notify popup that processing is complete
    chrome.runtime.sendMessage({ 
      type: 'SEED_PROCESSING_UPDATE', 
      seedId, 
      status: 'complete',
      seed: enhancedSeed
    }).catch(() => {});

    return { success: true, seedId, seed: enhancedSeed };
  } catch (err) {
    console.error('[Background] Failed to process enhanced seed:', err);
    
    // Update processing status to failed
    updateSeedProcessingStatus(seedId, 'all', 'failed');
    
    throw err;
  }
}

/**
 * Update seed processing status
 */
function updateSeedProcessingStatus(seedId, step, status) {
  chrome.storage.local.get(['odlagnaSeeds'], (result) => {
    const seeds = result.odlagnaSeeds || [];
    const seed = seeds.find(s => s.id === seedId);
    
    if (seed) {
      if (!seed.processing) {
        seed.processing = {};
      }
      
      if (step === 'all') {
        seed.processing.screenshot = status;
        seed.processing.content = status;
        seed.processing.embedding = status;
      } else {
        seed.processing[step] = status;
      }
      
      chrome.storage.local.set({ odlagnaSeeds: seeds });
      
      // Notify popup
      chrome.runtime.sendMessage({ 
        type: 'SEED_PROCESSING_UPDATE', 
        seedId, 
        step,
        status 
      }).catch(() => {});
    }
  });
}

/**
 * Extract and store enhanced seed content (legacy function for compatibility)
 */
async function extractAndStoreSeedContent(tabId, url, title) {
  try {
    console.log('[Background] Extracting content for:', url);

    // Initialize services if needed
    if (!contentExtractor) {
      initializeServices();
    }

    // Extract content
    const content = await contentExtractor.processContent(tabId, url);
    
    // Create enhanced seed
    const enhancedSeed = {
      url,
      title,
      timestamp: Date.now(),
      tag: '',
      content: {
        text: content.text,
        summary: content.summary,
        entities: content.entities,
        contentType: content.contentType,
        wordCount: content.wordCount
      },
      metadata: content.metadata,
      media: content.media,
      interactions: {
        viewCount: 1,
        lastViewed: Date.now(),
        timeSpent: 0,
        scrollDepth: 0
      }
    };

    // Save to database
    const seedId = await self.DatabaseManager.saveSeed(enhancedSeed);
    console.log('[Background] Enhanced seed saved:', seedId);

    return { success: true, seedId };
  } catch (err) {
    console.error('[Background] Failed to extract and store content:', err);
    throw err;
  }
}

/**
 * Handle content extraction request
 */
async function handleExtractContent(msg, sender) {
  const { tabId, url } = msg;
  
  if (!contentExtractor) {
    initializeServices();
  }

  const content = await contentExtractor.processContent(tabId, url);
  return { success: true, content };
}

/**
 * Queue blockchain upload (local-first approach)
 */
async function handleQueueBlockchainUpload(msg) {
  const { type, data } = msg;
  
  if (!offlineSyncService) {
    throw new Error('Offline sync service not initialized');
  }

  const queueId = await offlineSyncService.queueUpload(type, data);
  return { success: true, queueId };
}

/**
 * Get sync status
 */
async function handleGetSyncStatus() {
  if (!offlineSyncService) {
    return { success: false, error: 'Offline sync service not initialized' };
  }

  const status = offlineSyncService.getStatus();
  return { success: true, status };
}

/**
 * Retry failed syncs
 */
async function handleRetryFailedSyncs() {
  if (!offlineSyncService) {
    throw new Error('Offline sync service not initialized');
  }

  await offlineSyncService.retryFailedItems();
  return { success: true };
}

/**
 * Get privacy settings
 */
async function handleGetPrivacySettings() {
  if (!privacyService) {
    throw new Error('Privacy service not initialized');
  }

  const settings = privacyService.getAllSettings();
  return { success: true, settings };
}

/**
 * Update privacy settings
 */
async function handleUpdatePrivacySettings(msg) {
  if (!privacyService) {
    throw new Error('Privacy service not initialized');
  }

  const { key, value, action } = msg;
  
  // Handle special actions for excluded domains
  if (key === 'excludedDomains') {
    if (action === 'add') {
      await privacyService.addExcludedDomain(value);
    } else if (action === 'remove') {
      await privacyService.removeExcludedDomain(value);
    }
  } else {
    await privacyService.updateSetting(key, value);
  }
  
  return { success: true };
}

/**
 * Clear all user data
 */
async function handleClearAllData() {
  if (!privacyService) {
    throw new Error('Privacy service not initialized');
  }

  await privacyService.clearAllData();
  return { success: true };
}

/**
 * Get storage statistics
 */
async function handleGetStorageStats() {
  try {
    if (!storageService) {
      throw new Error('Storage service not initialized');
    }

    const stats = storageService.getStats();
    
    // Ensure stats object has all required properties with defaults
    const safeStats = {
      usage: stats?.usage ?? 0,
      quota: stats?.quota ?? 0,
      percentage: stats?.percentage ?? 0,
      percentageFormatted: stats?.percentageFormatted ?? '0%',
      usageFormatted: stats?.usageFormatted ?? '0 Bytes',
      quotaFormatted: stats?.quotaFormatted ?? '0 Bytes',
      availableFormatted: stats?.availableFormatted ?? '0 Bytes',
      seeds: stats?.seeds ?? 0,
      screenshots: stats?.screenshots ?? 0,
      embeddings: stats?.embeddings ?? 0
    };
    
    return { success: true, stats: safeStats };
  } catch (err) {
    console.error('[Background] Failed to get storage stats:', err);
    
    // Return default stats on error
    return {
      success: false,
      error: err.message,
      stats: {
        usage: 0,
        quota: 0,
        percentage: 0,
        percentageFormatted: '0%',
        usageFormatted: '0 Bytes',
        quotaFormatted: '0 Bytes',
        availableFormatted: '0 Bytes',
        seeds: 0,
        screenshots: 0,
        embeddings: 0
      }
    };
  }
}

/**
 * Manual cleanup
 */
async function handleManualCleanup(msg) {
  if (!storageService) {
    throw new Error('Storage service not initialized');
  }

  const { options } = msg;
  const results = await storageService.manualCleanup(options);
  return { success: true, results };
}

/**
 * Get performance metrics
 */
async function handleGetPerformanceMetrics() {
  if (!performanceService) {
    throw new Error('Performance service not initialized');
  }

  const metrics = performanceService.getMetrics();
  return { success: true, metrics };
}

/**
 * Start activity tracking for a tab
 * Requirement 1.1: Capture comprehensive activity data
 */
async function handleStartActivityTracking(msg) {
  try {
    if (!activityCaptureService) {
      throw new Error('Activity capture service not initialized');
    }

    const { url, title } = msg;
    const tabId = msg.tabId || (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
    
    if (!tabId) {
      throw new Error('No active tab found');
    }

    const activityId = await activityCaptureService.startTracking(tabId, url, title);
    console.log('[Background] Started activity tracking:', activityId);
    
    // Register with automatic summary service
    // Requirement 6.1: Track activity and set up timeout
    if (automaticSummaryService) {
      automaticSummaryService.registerActivity(tabId, activityId, url);
    }
    
    return { success: true, activityId };
  } catch (err) {
    console.error('[Background] Failed to start activity tracking:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Record scroll event
 * Requirement 1.4: Track scroll depth and visible content
 */
async function handleRecordScroll(msg) {
  try {
    if (!activityCaptureService) {
      throw new Error('Activity capture service not initialized');
    }

    const { activityId, scrollDepth, visibleContent, timestamp, tabId } = msg;
    activityCaptureService.recordScroll(scrollDepth, visibleContent, timestamp);
    
    // Update interaction time for timeout reset
    // Requirement 6.1: Reset timer on user interaction
    if (automaticSummaryService && tabId) {
      automaticSummaryService.updateInteraction(tabId);
    }
    
    return { success: true };
  } catch (err) {
    console.error('[Background] Failed to record scroll:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Record user interaction
 * Requirement 5.4: Track clicks, focus, and input events
 */
async function handleRecordInteraction(msg) {
  try {
    if (!activityCaptureService) {
      throw new Error('Activity capture service not initialized');
    }

    const { activityId, interactionType, target, data } = msg;
    activityCaptureService.recordInteraction(interactionType, target, data);
    
    return { success: true };
  } catch (err) {
    console.error('[Background] Failed to record interaction:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Record media playback
 * Requirement 1.1: Capture media consumption
 */
async function handleRecordMediaPlayback(msg) {
  try {
    if (!activityCaptureService) {
      throw new Error('Activity capture service not initialized');
    }

    const { activityId, mediaType, title, duration, metadata } = msg;
    activityCaptureService.recordMediaPlayback(mediaType, title, duration, metadata);
    
    return { success: true };
  } catch (err) {
    console.error('[Background] Failed to record media playback:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Update activity content
 * Requirement 1.1: Capture content viewed
 */
async function handleUpdateActivityContent(msg) {
  try {
    if (!activityCaptureService) {
      throw new Error('Activity capture service not initialized');
    }

    const { activityId, content } = msg;
    activityCaptureService.updateContent(content);
    
    return { success: true };
  } catch (err) {
    console.error('[Background] Failed to update activity content:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Record viewport view
 * Requirement 5.2, 5.3: Track element visibility and viewing duration
 */
async function handleRecordViewportView(msg) {
  try {
    if (!activityCaptureService) {
      throw new Error('Activity capture service not initialized');
    }

    const { activityId, elementId, elementType, totalViewTime } = msg;
    
    // Store viewport view data in current activity
    if (activityCaptureService.isTracking()) {
      const activity = activityCaptureService.getCurrentActivity();
      if (!activity.viewportViews) {
        activity.viewportViews = [];
      }
      
      activity.viewportViews.push({
        elementId,
        elementType,
        totalViewTime,
        timestamp: Date.now()
      });
    }
    
    return { success: true };
  } catch (err) {
    console.error('[Background] Failed to record viewport view:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Finalize activity tracking
 * Requirement 1.1: Complete activity data capture
 */
async function handleFinalizeActivity(msg) {
  try {
    if (!activityCaptureService) {
      throw new Error('Activity capture service not initialized');
    }

    const { activityId } = msg;
    const activity = await activityCaptureService.finalizeActivity();
    
    if (activity && activityCaptureService.validateActivity(activity)) {
      console.log('[Background] Activity finalized and validated:', activity.id);
      
      // TODO: In future tasks, this will trigger summary generation
      // For now, just log the activity
      console.log('[Background] Activity data:', {
        duration: activity.duration,
        scrollDepth: activity.scrollData.maxDepth,
        interactions: activity.interactions.length,
        media: activity.media.length,
        viewportViews: activity.viewportViews?.length || 0
      });
    }
    
    return { success: true, activity };
  } catch (err) {
    console.error('[Background] Failed to finalize activity:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Get service diagnostics with blockchain connection status
 * Requirement 1.4, 1.5: Include blockchain connection status in diagnostics
 */
async function handleGetServiceDiagnostics() {
  try {
    const diagnostics = self.ServiceDiagnostics;
    const report = diagnostics.getReport();
    const health = diagnostics.checkHealth();
    
    // Add blockchain connection status to diagnostics
    let blockchainStatus = null;
    if (self.blockchainConfigService && self.connectionValidator) {
      try {
        const validation = await validateBlockchainConnection();
        blockchainStatus = {
          valid: validation.valid,
          hardhatDetected: self.blockchainConfigService.config.activeNetwork === 'hardhat' ? 
            await self.blockchainConfigService.detectHardhatNode() : null,
          activeNetwork: self.blockchainConfigService.config.activeNetwork,
          contractAddress: self.blockchainConfigService.config.contractAddress,
          autoSwitch: self.blockchainConfigService.config.autoSwitch,
          validation: validation.validation
        };
      } catch (err) {
        blockchainStatus = {
          error: err.message
        };
      }
    }
    
    return { 
      success: true, 
      report,
      health,
      blockchainStatus
    };
  } catch (err) {
    console.error('[Background] Failed to get service diagnostics:', err);
    throw err;
  }
}

/**
 * Validate connection before blockchain operation
 * Requirement 1.4: Verify the active network before blockchain operations
 * Requirement 1.5: Display clear error message when blockchain operations are attempted on wrong network
 */
async function handleValidateConnectionBeforeOperation() {
  try {
    const validationResult = await validateBlockchainConnection();
    
    if (!validationResult.valid) {
      console.warn('[Background] Blockchain connection validation failed:', validationResult.error);
      return {
        success: false,
        valid: false,
        error: validationResult.error,
        code: validationResult.code,
        action: validationResult.action,
        validation: validationResult.validation
      };
    }
    
    console.log('[Background] Blockchain connection validated successfully');
    return {
      success: true,
      valid: true,
      validation: validationResult.validation
    };
  } catch (err) {
    console.error('[Background] Failed to validate blockchain connection:', err);
    throw err;
  }
}

/**
 * Get blockchain configuration
 * Requirement 5.1: Read blockchain configuration
 */
async function handleGetBlockchainConfig() {
  try {
    // Check if blockchain services are initialized
    if (!self.blockchainConfigService) {
      console.log('[Background] Blockchain config service not initialized, initializing now...');
      await initializeBlockchainServices();
    }

    const config = self.blockchainConfigService.getConfig();
    return { success: true, config };
  } catch (err) {
    console.error('[Background] Failed to get blockchain config:', err);
    throw err;
  }
}

/**
 * Validate blockchain connection
 * Requirement 3.5: Validate all blockchain prerequisites
 */
async function handleValidateBlockchainConnection() {
  try {
    // Check if blockchain services are initialized
    if (!self.connectionValidator) {
      console.log('[Background] Connection validator not initialized, initializing now...');
      await initializeBlockchainServices();
    }

    const validation = await self.connectionValidator.validateAll();
    return { success: true, validation };
  } catch (err) {
    console.error('[Background] Failed to validate blockchain connection:', err);
    throw err;
  }
}

/**
 * Switch to Hardhat network
 * Requirement 1.2: Prompt MetaMask to switch to Hardhat network
 */
async function handleSwitchToHardhat() {
  try {
    // Check if blockchain services are initialized
    if (!self.networkSwitcherService) {
      console.log('[Background] Network switcher not initialized, initializing now...');
      await initializeBlockchainServices();
    }

    const result = await self.networkSwitcherService.switchToHardhat();
    
    if (result.success) {
      return { 
        success: true, 
        network: result.network,
        chainId: result.chainId
      };
    } else {
      return {
        success: false,
        error: result.error,
        code: result.code,
        manualInstructions: result.manualInstructions
      };
    }
  } catch (err) {
    console.error('[Background] Failed to switch to Hardhat:', err);
    throw err;
  }
}

/**
 * Set contract address
 * Requirement 2.1, 2.3, 2.4, 2.5: Store, validate, and notify contract address updates
 */
async function handleSetContractAddress(msg) {
  try {
    // Check if blockchain services are initialized
    if (!self.blockchainConfigService || !self.contractAddressDetector) {
      console.log('[Background] Blockchain services not initialized, initializing now...');
      await initializeBlockchainServices();
    }

    const { address } = msg;
    
    // Use the detector to update address with notification
    const result = await self.contractAddressDetector.updateContractAddress(address, 'manual');
    
    if (result.success) {
      return { 
        success: true,
        address: result.address,
        isNewAddress: result.isNewAddress,
        message: result.message
      };
    } else {
      return { success: false, error: result.error };
    }
  } catch (err) {
    console.error('[Background] Failed to set contract address:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Detect contract address automatically
 * Requirement 2.1, 2.2: Auto-detect contract address with fallback
 */
async function handleDetectContractAddress() {
  try {
    if (!self.contractAddressDetector) {
      console.log('[Background] Contract address detector not initialized, initializing now...');
      await initializeBlockchainServices();
    }

    const result = await self.contractAddressDetector.detectContractAddress();
    return result;
  } catch (err) {
    console.error('[Background] Failed to detect contract address:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Get current contract address
 * Requirement 2.1: Read deployed contract address
 */
async function handleGetContractAddress() {
  try {
    if (!self.blockchainConfigService) {
      console.log('[Background] Blockchain config service not initialized, initializing now...');
      await initializeBlockchainServices();
    }

    const address = self.blockchainConfigService.getContractAddress();
    return { success: true, address };
  } catch (err) {
    console.error('[Background] Failed to get contract address:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Validate contract address format
 * Requirement 2.3: Validate contract address format
 */
async function handleValidateContractAddress(msg) {
  try {
    if (!self.blockchainConfigService) {
      console.log('[Background] Blockchain config service not initialized, initializing now...');
      await initializeBlockchainServices();
    }

    const { address } = msg;
    const valid = self.blockchainConfigService.validateContractAddress(address);
    return { success: true, valid };
  } catch (err) {
    console.error('[Background] Failed to validate contract address:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Verify contract is deployed at address
 * Requirement 2.1: Validate contract deployment
 */
async function handleVerifyContractDeployed(msg) {
  try {
    if (!self.contractAddressDetector) {
      console.log('[Background] Contract address detector not initialized, initializing now...');
      await initializeBlockchainServices();
    }

    const { address } = msg;
    const result = await self.contractAddressDetector.verifyContractDeployed(address);
    return result;
  } catch (err) {
    console.error('[Background] Failed to verify contract deployment:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Get deployment instructions
 * Requirement 2.2: Provide deployment instructions
 */
async function handleGetDeploymentInstructions() {
  try {
    if (!self.contractAddressDetector) {
      console.log('[Background] Contract address detector not initialized, initializing now...');
      await initializeBlockchainServices();
    }

    const instructions = self.contractAddressDetector.getDeploymentInstructions();
    return { success: true, instructions };
  } catch (err) {
    console.error('[Background] Failed to get deployment instructions:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Get manual input instructions
 * Requirement 2.2: Display instructions when contract address not found
 */
async function handleGetManualInputInstructions() {
  try {
    if (!self.contractAddressDetector) {
      console.log('[Background] Contract address detector not initialized, initializing now...');
      await initializeBlockchainServices();
    }

    const instructions = self.contractAddressDetector.getManualInputInstructions();
    return { success: true, instructions };
  } catch (err) {
    console.error('[Background] Failed to get manual input instructions:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Set active network
 * Requirement 5.1: Write network settings
 */
async function handleSetActiveNetwork(msg) {
  try {
    // Check if blockchain services are initialized
    if (!self.blockchainConfigService) {
      console.log('[Background] Blockchain config service not initialized, initializing now...');
      await initializeBlockchainServices();
    }

    const { network } = msg;
    await self.blockchainConfigService.setActiveNetwork(network);
    
    return { success: true };
  } catch (err) {
    console.error('[Background] Failed to set active network:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Set auto-switch setting
 * Requirement 1.1: Auto-switch configuration
 */
async function handleSetAutoSwitch(msg) {
  try {
    // Check if blockchain services are initialized
    if (!self.blockchainConfigService) {
      console.log('[Background] Blockchain config service not initialized, initializing now...');
      await initializeBlockchainServices();
    }

    const { enabled } = msg;
    await self.blockchainConfigService.setAutoSwitch(enabled);
    
    return { success: true };
  } catch (err) {
    console.error('[Background] Failed to set auto-switch:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Initialize blockchain services
 */
async function initializeBlockchainServices() {
  try {
    console.log('[Background] Initializing blockchain services...');
    
    // Initialize blockchain config service
    if (!self.blockchainConfigService) {
      self.blockchainConfigService = new BlockchainConfigService();
      await self.blockchainConfigService.loadConfig();
      console.log('[Background] Blockchain config service initialized');
    }
    
    // Initialize network switcher service
    if (!self.networkSwitcherService) {
      self.networkSwitcherService = new NetworkSwitcherService(self.blockchainConfigService);
      console.log('[Background] Network switcher service initialized');
    }
    
    // Initialize connection validator
    if (!self.connectionValidator) {
      self.connectionValidator = new ConnectionValidator(self.blockchainConfigService);
      console.log('[Background] Connection validator initialized');
    }
    
    console.log('[Background] All blockchain services initialized successfully');
  } catch (err) {
    console.error('[Background] Failed to initialize blockchain services:', err);
    throw err;
  }
}

/**
 * Validate blockchain connection before operations
 * Requirement 1.4: Verify the active network matches Hardhat before blockchain operations
 * Requirement 1.5: Display clear error message with network switching instructions
 */
async function validateBlockchainConnection() {
  try {
    // Ensure services are initialized
    if (!self.connectionValidator) {
      await initializeBlockchainServices();
    }
    
    // Run validation
    const validation = await self.connectionValidator.validateAll();
    
    // Check for critical errors
    if (!validation.metamaskInstalled) {
      return {
        valid: false,
        error: 'MetaMask is not installed',
        code: 'NO_METAMASK',
        action: 'Install MetaMask from https://metamask.io',
        validation
      };
    }
    
    if (!validation.hardhatRunning && self.blockchainConfigService.config.activeNetwork === 'hardhat') {
      return {
        valid: false,
        error: 'Hardhat node is not running',
        code: 'HARDHAT_NOT_RUNNING',
        action: 'Start Hardhat node with: npx hardhat node',
        validation
      };
    }
    
    if (!validation.correctNetwork) {
      return {
        valid: false,
        error: 'Connected to wrong network',
        code: 'WRONG_NETWORK',
        action: 'Switch to the correct network in MetaMask or use the "Switch Network" button',
        validation
      };
    }
    
    if (!validation.contractDeployed && self.blockchainConfigService.config.contractAddress) {
      return {
        valid: false,
        error: 'Contract not deployed at configured address',
        code: 'CONTRACT_NOT_DEPLOYED',
        action: 'Deploy contract with: npx hardhat run scripts/deploy.js --network localhost',
        validation
      };
    }
    
    // All checks passed
    return {
      valid: true,
      validation
    };
  } catch (err) {
    console.error('[Background] Blockchain connection validation failed:', err);
    return {
      valid: false,
      error: err.message,
      code: 'VALIDATION_ERROR',
      action: 'Check console for details'
    };
  }
}

/**
 * Message listener for handling requests from popup and content scripts
 * Routes messages to appropriate handler functions
 */
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  console.log('[Background] Received message:', msg.type);
  
  // Handle async operations
  (async () => {
    try {
      let response;
      
      switch (msg.type) {
        // Blockchain configuration messages
        case 'GET_BLOCKCHAIN_CONFIG':
          response = await handleGetBlockchainConfig();
          break;
          
        case 'VALIDATE_BLOCKCHAIN_CONNECTION':
          response = await handleValidateBlockchainConnection();
          break;
          
        case 'SWITCH_TO_HARDHAT':
          response = await handleSwitchToHardhat();
          break;
          
        case 'SET_CONTRACT_ADDRESS':
          response = await handleSetContractAddress(msg);
          break;
          
        case 'DETECT_CONTRACT_ADDRESS':
          response = await handleDetectContractAddress();
          break;
          
        case 'GET_CONTRACT_ADDRESS':
          response = await handleGetContractAddress();
          break;
          
        case 'VALIDATE_CONTRACT_ADDRESS':
          response = await handleValidateContractAddress(msg);
          break;
          
        case 'VERIFY_CONTRACT_DEPLOYED':
          response = await handleVerifyContractDeployed(msg);
          break;
          
        case 'GET_DEPLOYMENT_INSTRUCTIONS':
          response = await handleGetDeploymentInstructions();
          break;
          
        case 'GET_MANUAL_INPUT_INSTRUCTIONS':
          response = await handleGetManualInputInstructions();
          break;
          
        case 'SET_ACTIVE_NETWORK':
          response = await handleSetActiveNetwork(msg);
          break;
          
        case 'SET_AUTO_SWITCH':
          response = await handleSetAutoSwitch(msg);
          break;
        
        // Storage and privacy messages
        case 'GET_STORAGE_STATS':
          response = await handleGetStorageStats();
          break;
          
        case 'GET_PRIVACY_SETTINGS':
          response = await handleGetPrivacySettings();
          break;
          
        case 'UPDATE_PRIVACY_SETTINGS':
          response = await handleUpdatePrivacySettings(msg);
          break;
          
        case 'CLEAR_ALL_DATA':
          response = await handleClearAllData();
          break;
          
        case 'MANUAL_CLEANUP':
          response = await handleManualCleanup(msg);
          break;
          
        case 'GET_PERFORMANCE_METRICS':
          response = await handleGetPerformanceMetrics();
          break;
          
        // Activity tracking messages
        case 'START_ACTIVITY_TRACKING':
          response = await handleStartActivityTracking(msg);
          break;
          
        case 'RECORD_SCROLL':
          response = await handleRecordScroll(msg);
          break;
          
        case 'RECORD_INTERACTION':
          response = await handleRecordInteraction(msg);
          break;
          
        case 'RECORD_MEDIA_PLAYBACK':
          response = await handleRecordMediaPlayback(msg);
          break;
          
        case 'UPDATE_ACTIVITY_CONTENT':
          response = await handleUpdateActivityContent(msg);
          break;
          
        case 'FINALIZE_ACTIVITY':
          response = await handleFinalizeActivity(msg);
          break;
          
        case 'RECORD_VIEWPORT_VIEW':
          response = await handleRecordViewportView(msg);
          break;
          
        default:
          response = { success: false, error: `Unknown message type: ${msg.type}` };
      }
      
      sendResponse(response);
    } catch (err) {
      console.error('[Background] Error handling message:', err);
      sendResponse({ success: false, error: err.message });
    }
  })();
  
  // Return true to indicate async response
  return true;
});

console.log('[Background] Message listener registered');
