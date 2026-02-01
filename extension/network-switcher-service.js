/**
 * Network Switcher Service
 * 
 * Handles MetaMask network switching with retry logic and verification.
 * Provides automatic and manual network switching capabilities.
 * 
 * Requirements: 1.2, 1.3, 4.1, 4.2, 4.3, 4.4
 */

class NetworkSwitcherService {
  constructor(configService) {
    this.configService = configService;
    this.maxRetries = 3; // Requirement 4.2: Retry with exponential backoff
    this.baseDelay = 1000; // 1 second base delay
    this.switching = false;
  }

  /**
   * Switch to Hardhat network
   * Requirement 1.2: Prompt MetaMask to switch to Hardhat network
   */
  async switchToHardhat() {
    const network = this.configService.getActiveNetwork();
    console.log('[NetworkSwitcher] Switching to Hardhat network:', network);
    return await this.switchNetwork(network);
  }

  /**
   * Switch to specified network with retry logic
   * Requirements 4.1, 4.2, 4.3: Network switching with retry and verification
   * 
   * @param {Object} network - Network configuration object
   * @param {number} retryCount - Current retry attempt (internal use)
   * @returns {Object} Result object with success status and details
   */
  async switchNetwork(network, retryCount = 0) {
    // Prevent concurrent switch operations
    if (this.switching) {
      console.log('[NetworkSwitcher] Switch already in progress');
      return {
        success: false,
        error: 'Network switch already in progress'
      };
    }

    this.switching = true;

    try {
      console.log(`[NetworkSwitcher] Attempting to switch to ${network.name} (attempt ${retryCount + 1}/${this.maxRetries + 1})`);
      
      // Requirement 4.1: Wait for confirmation before proceeding
      const response = await this.requestNetworkSwitch(network);
      
      if (response.success) {
        // Requirement 4.3: Verify the new network before resuming operations
        console.log('[NetworkSwitcher] Switch request successful, verifying...');
        const verified = await this.verifyNetwork(network.chainId);
        
        if (verified) {
          console.log(`[NetworkSwitcher] Successfully switched to ${network.name}`);
          this.switching = false;
          return { 
            success: true, 
            network: network.name,
            chainId: network.chainId
          };
        } else {
          throw new Error('Network switch verification failed - chain ID mismatch');
        }
      } else {
        throw new Error(response.error || 'Network switch request failed');
      }
      
    } catch (err) {
      console.error(`[NetworkSwitcher] Switch failed (attempt ${retryCount + 1}):`, err);
      
      // Requirement 4.2: Retry with exponential backoff
      if (retryCount < this.maxRetries) {
        const delay = this.baseDelay * Math.pow(2, retryCount);
        console.log(`[NetworkSwitcher] Retrying in ${delay}ms...`);
        
        this.switching = false;
        await new Promise(resolve => setTimeout(resolve, delay));
        
        return await this.switchNetwork(network, retryCount + 1);
      }
      
      // Max retries exceeded
      console.error('[NetworkSwitcher] Max retries exceeded');
      this.switching = false;
      
      // Requirement 4.4, 4.5: Provide manual switching instructions
      return {
        success: false,
        error: err.message,
        code: err.code,
        manualInstructions: this.getManualSwitchInstructions(network)
      };
    }
  }

  /**
   * Request network switch via injected script
   * Requirement 1.2: Communicate with MetaMask through injected script
   * 
   * @param {Object} network - Network configuration
   * @returns {Promise<Object>} Response from MetaMask
   */
  async requestNetworkSwitch(network) {
    return new Promise((resolve) => {
      chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
        if (!tabs || tabs.length === 0) {
          console.error('[NetworkSwitcher] No active tab found');
          resolve({ 
            success: false, 
            error: 'No active tab found. Please open a webpage to switch networks.' 
          });
          return;
        }

        const tab = tabs[0];
        
        // Check if tab has a valid URL (not chrome:// or extension pages)
        if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) {
          console.error('[NetworkSwitcher] Cannot inject into system page');
          resolve({
            success: false,
            error: 'Cannot switch network on system pages. Please open a regular webpage.'
          });
          return;
        }

        try {
          // Prepare chain configuration for wallet_addEthereumChain
          const chainConfig = {
            chainId: network.chainId,
            chainName: network.name,
            rpcUrls: [network.rpcUrl],
            nativeCurrency: network.currency || {
              name: 'ETH',
              symbol: 'ETH',
              decimals: 18
            }
          };

          // Send message to content script, which forwards to injected script
          const response = await chrome.tabs.sendMessage(tab.id, {
            type: 'ODLAGNA_REQUEST',
            action: 'SWITCH_CHAIN',
            params: {
              chainId: network.chainId,
              chainConfig: chainConfig
            }
          });
          
          console.log('[NetworkSwitcher] Switch response:', response);
          resolve(response);
          
        } catch (err) {
          console.error('[NetworkSwitcher] Failed to send switch request:', err);
          resolve({ 
            success: false, 
            error: err.message || 'Failed to communicate with page'
          });
        }
      });
    });
  }

  /**
   * Verify that the current network matches expected chain ID
   * Requirement 4.3: Verify the new network before resuming operations
   * 
   * @param {string} expectedChainId - Expected chain ID in hex format
   * @returns {Promise<boolean>} True if network matches
   */
  async verifyNetwork(expectedChainId) {
    try {
      console.log('[NetworkSwitcher] Verifying network, expected:', expectedChainId);
      
      // Add small delay to allow MetaMask to complete the switch
      await new Promise(resolve => setTimeout(resolve, 500));
      
      const response = await this.getCurrentChainId();
      
      if (response && response.chainId) {
        const matches = response.chainId.toLowerCase() === expectedChainId.toLowerCase();
        console.log('[NetworkSwitcher] Verification result:', {
          current: response.chainId,
          expected: expectedChainId,
          matches
        });
        return matches;
      }
      
      console.warn('[NetworkSwitcher] Could not get current chain ID for verification');
      return false;
      
    } catch (err) {
      console.error('[NetworkSwitcher] Verification failed:', err);
      return false;
    }
  }

  /**
   * Get current chain ID from MetaMask
   * 
   * @returns {Promise<Object>} Object with chainId property
   */
  async getCurrentChainId() {
    return new Promise((resolve) => {
      chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
        if (!tabs || tabs.length === 0) {
          console.error('[NetworkSwitcher] No active tab for chain ID check');
          resolve({ chainId: null });
          return;
        }

        const tab = tabs[0];
        
        // Check if tab has a valid URL
        if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) {
          console.error('[NetworkSwitcher] Cannot check chain ID on system page');
          resolve({ chainId: null });
          return;
        }

        try {
          const response = await chrome.tabs.sendMessage(tab.id, {
            type: 'ODLAGNA_REQUEST',
            action: 'GET_CHAIN_ID'
          });
          
          console.log('[NetworkSwitcher] Current chain ID:', response);
          resolve(response);
          
        } catch (err) {
          console.error('[NetworkSwitcher] Failed to get chain ID:', err);
          resolve({ chainId: null });
        }
      });
    });
  }

  /**
   * Generate manual switch instructions for user
   * Requirement 4.5: Provide manual switching instructions when automatic fails
   * 
   * @param {Object} network - Network configuration
   * @returns {Object} Instructions object with title and steps
   */
  getManualSwitchInstructions(network) {
    return {
      title: `Switch to ${network.name} Manually`,
      steps: [
        '1. Open MetaMask extension',
        '2. Click the network dropdown at the top',
        `3. Look for "${network.name}" in the list`,
        '4. If not found, click "Add Network" or "Add network manually"',
        '5. Enter these network details:',
        `   • Network Name: ${network.name}`,
        `   • RPC URL: ${network.rpcUrl}`,
        `   • Chain ID: ${network.chainIdDecimal || parseInt(network.chainId, 16)}`,
        `   • Currency Symbol: ${network.currency?.symbol || 'ETH'}`,
        '6. Click "Save" and then select the network'
      ],
      networkDetails: {
        name: network.name,
        rpcUrl: network.rpcUrl,
        chainId: network.chainIdDecimal || parseInt(network.chainId, 16),
        chainIdHex: network.chainId,
        currencySymbol: network.currency?.symbol || 'ETH',
        currencyName: network.currency?.name || 'Ether',
        decimals: network.currency?.decimals || 18
      }
    };
  }

  /**
   * Check if a network switch is currently in progress
   * 
   * @returns {boolean} True if switching
   */
  isSwitching() {
    return this.switching;
  }

  /**
   * Switch to network by name
   * 
   * @param {string} networkName - Name of network in config (e.g., 'hardhat', 'sepolia')
   * @returns {Promise<Object>} Result object
   */
  async switchToNetworkByName(networkName) {
    const network = this.configService.getNetwork(networkName);
    
    if (!network) {
      return {
        success: false,
        error: `Unknown network: ${networkName}`
      };
    }
    
    return await this.switchNetwork(network);
  }

  /**
   * Get the current network from MetaMask
   * 
   * @returns {Promise<Object>} Current network info
   */
  async getCurrentNetwork() {
    try {
      const response = await this.getCurrentChainId();
      
      if (response && response.chainId) {
        // Try to match with known networks
        const networks = this.configService.getNetworks();
        
        for (const [name, network] of Object.entries(networks)) {
          if (network.chainId.toLowerCase() === response.chainId.toLowerCase()) {
            return {
              chainId: response.chainId,
              name: network.name,
              networkKey: name,
              matched: true
            };
          }
        }
        
        // Unknown network
        return {
          chainId: response.chainId,
          name: 'Unknown Network',
          networkKey: null,
          matched: false
        };
      }
      
      return {
        chainId: null,
        name: 'Not Connected',
        networkKey: null,
        matched: false
      };
      
    } catch (err) {
      console.error('[NetworkSwitcher] Failed to get current network:', err);
      return {
        chainId: null,
        name: 'Error',
        networkKey: null,
        matched: false,
        error: err.message
      };
    }
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = NetworkSwitcherService;
}
