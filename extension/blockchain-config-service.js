/**
 * Blockchain Configuration Service
 * 
 * Manages blockchain network configuration and contract addresses.
 * Handles Hardhat node detection, network settings, and configuration persistence.
 * 
 * Requirements: 1.1, 2.1, 2.3, 5.1
 */

class BlockchainConfigService {
  constructor() {
    this.config = {
      networks: {
        hardhat: {
          name: 'Hardhat Local',
          rpcUrl: 'http://localhost:8545',
          chainId: '0x7a69', // 31337 in hex
          chainIdDecimal: 31337,
          currency: {
            name: 'ETH',
            symbol: 'ETH',
            decimals: 18
          }
        },
        sepolia: {
          name: 'Sepolia Testnet',
          rpcUrl: 'https://sepolia.infura.io/v3/YOUR_KEY',
          chainId: '0xaa36a7', // 11155111 in hex
          chainIdDecimal: 11155111,
          currency: {
            name: 'ETH',
            symbol: 'ETH',
            decimals: 18
          }
        }
      },
      activeNetwork: 'hardhat',
      contractAddress: null,
      autoSwitch: true
    };
    
    this.initialized = false;
  }

  /**
   * Load configuration from chrome.storage.local
   * Requirement 5.1: Configuration persistence
   */
  async loadConfig() {
    try {
      const stored = await chrome.storage.local.get('blockchainConfig');
      if (stored.blockchainConfig) {
        // Merge stored config with defaults to handle new fields
        this.config = {
          ...this.config,
          ...stored.blockchainConfig,
          networks: {
            ...this.config.networks,
            ...(stored.blockchainConfig.networks || {})
          }
        };
        console.log('[BlockchainConfig] Configuration loaded:', this.config);
      } else {
        console.log('[BlockchainConfig] No stored config, using defaults');
      }
      this.initialized = true;
      return this.config;
    } catch (err) {
      console.error('[BlockchainConfig] Failed to load config:', err);
      this.initialized = true;
      return this.config;
    }
  }

  /**
   * Save configuration to chrome.storage.local
   * Requirement 5.1: Configuration persistence
   */
  async saveConfig() {
    try {
      await chrome.storage.local.set({ blockchainConfig: this.config });
      console.log('[BlockchainConfig] Configuration saved');
      return true;
    } catch (err) {
      console.error('[BlockchainConfig] Failed to save config:', err);
      return false;
    }
  }

  /**
   * Detect if Hardhat node is running at localhost:8545
   * Requirement 1.1: Check if Hardhat node is running
   */
  async detectHardhatNode() {
    try {
      console.log('[BlockchainConfig] Detecting Hardhat node...');
      
      const response = await fetch('http://localhost:8545', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'eth_chainId',
          params: [],
          id: 1
        })
      });
      
      if (response.ok) {
        const data = await response.json();
        const isHardhat = data.result === '0x7a69'; // Hardhat chain ID
        console.log('[BlockchainConfig] Hardhat detection result:', {
          chainId: data.result,
          isHardhat
        });
        return isHardhat;
      }
      
      console.log('[BlockchainConfig] Hardhat node not responding');
      return false;
    } catch (err) {
      console.log('[BlockchainConfig] Hardhat node not running:', err.message);
      return false;
    }
  }

  /**
   * Read contract address from storage
   * Requirement 2.1: Read deployed contract address
   */
  async readContractAddress() {
    try {
      const stored = await chrome.storage.local.get('contractAddress');
      if (stored.contractAddress) {
        this.config.contractAddress = stored.contractAddress;
        console.log('[BlockchainConfig] Contract address loaded:', stored.contractAddress);
        return stored.contractAddress;
      }
      console.log('[BlockchainConfig] No contract address found');
      return null;
    } catch (err) {
      console.error('[BlockchainConfig] Failed to read contract address:', err);
      return null;
    }
  }

  /**
   * Auto-detect contract address from deployment artifacts
   * Requirement 2.1: Read deployed contract address from Hardhat deployment artifacts
   * Requirement 2.2: Fallback to manual address input when not found
   */
  async autoDetectContractAddress() {
    console.log('[BlockchainConfig] Attempting auto-detection of contract address...');
    
    try {
      // First check if we already have a valid address
      const existingAddress = await this.readContractAddress();
      if (existingAddress && this.validateContractAddress(existingAddress)) {
        console.log('[BlockchainConfig] Using existing contract address:', existingAddress);
        return {
          success: true,
          address: existingAddress,
          source: 'existing',
          message: 'Using previously configured contract address'
        };
      }

      // If no existing address, return instructions for manual input
      // Note: Browser extensions cannot directly access file system to read Hardhat artifacts
      // Users must manually input the address after deployment
      console.log('[BlockchainConfig] No contract address found, manual input required');
      return {
        success: false,
        address: null,
        source: null,
        message: 'Contract address not found. Please deploy contract and enter address manually.',
        requiresManualInput: true
      };

    } catch (err) {
      console.error('[BlockchainConfig] Auto-detection failed:', err);
      return {
        success: false,
        address: null,
        error: err.message,
        requiresManualInput: true
      };
    }
  }

  /**
   * Validate Ethereum contract address format
   * Requirement 2.3: Validate contract address format
   */
  validateContractAddress(address) {
    if (!address || typeof address !== 'string') {
      return false;
    }
    
    // Check if address matches Ethereum address format (0x followed by 40 hex characters)
    const isValid = /^0x[a-fA-F0-9]{40}$/.test(address);
    
    if (!isValid) {
      console.log('[BlockchainConfig] Invalid contract address format:', address);
    }
    
    return isValid;
  }

  /**
   * Set contract address with validation
   * Requirement 2.1, 2.3: Store and validate contract address
   */
  async setContractAddress(address) {
    if (!this.validateContractAddress(address)) {
      throw new Error('Invalid contract address format. Expected 0x followed by 40 hexadecimal characters.');
    }
    
    this.config.contractAddress = address;
    
    try {
      await chrome.storage.local.set({ contractAddress: address });
      await this.saveConfig();
      console.log('[BlockchainConfig] Contract address set:', address);
      return true;
    } catch (err) {
      console.error('[BlockchainConfig] Failed to set contract address:', err);
      throw err;
    }
  }

  /**
   * Get the currently active network configuration
   * Requirement 5.1: Read network settings
   */
  getActiveNetwork() {
    const network = this.config.networks[this.config.activeNetwork];
    if (!network) {
      console.warn('[BlockchainConfig] Active network not found, defaulting to hardhat');
      return this.config.networks.hardhat;
    }
    return network;
  }

  /**
   * Set the active network
   * Requirement 5.1: Write network settings
   */
  async setActiveNetwork(networkName) {
    if (!this.config.networks[networkName]) {
      throw new Error(`Unknown network: ${networkName}`);
    }
    
    console.log('[BlockchainConfig] Setting active network to:', networkName);
    this.config.activeNetwork = networkName;
    await this.saveConfig();
    return true;
  }

  /**
   * Get all available networks
   */
  getNetworks() {
    return this.config.networks;
  }

  /**
   * Get network by name
   */
  getNetwork(networkName) {
    return this.config.networks[networkName] || null;
  }

  /**
   * Add or update a custom network
   * Requirement 5.1: Write network settings
   */
  async addNetwork(networkName, networkConfig) {
    // Validate required fields
    if (!networkConfig.name || !networkConfig.rpcUrl || !networkConfig.chainId) {
      throw new Error('Network configuration must include name, rpcUrl, and chainId');
    }
    
    this.config.networks[networkName] = {
      name: networkConfig.name,
      rpcUrl: networkConfig.rpcUrl,
      chainId: networkConfig.chainId,
      chainIdDecimal: networkConfig.chainIdDecimal || parseInt(networkConfig.chainId, 16),
      currency: networkConfig.currency || {
        name: 'ETH',
        symbol: 'ETH',
        decimals: 18
      }
    };
    
    console.log('[BlockchainConfig] Network added/updated:', networkName);
    await this.saveConfig();
    return true;
  }

  /**
   * Get contract address
   */
  getContractAddress() {
    return this.config.contractAddress;
  }

  /**
   * Get auto-switch setting
   */
  getAutoSwitch() {
    return this.config.autoSwitch;
  }

  /**
   * Set auto-switch setting
   */
  async setAutoSwitch(enabled) {
    this.config.autoSwitch = !!enabled;
    await this.saveConfig();
    console.log('[BlockchainConfig] Auto-switch set to:', this.config.autoSwitch);
    return true;
  }

  /**
   * Get full configuration
   */
  getConfig() {
    return { ...this.config };
  }

  /**
   * Check if service is initialized
   */
  isInitialized() {
    return this.initialized;
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = BlockchainConfigService;
}
