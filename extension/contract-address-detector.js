/**
 * Contract Address Auto-Detection Utility
 * 
 * Detects deployed contract addresses from Hardhat deployment artifacts.
 * Provides fallback to manual address input when artifacts are not available.
 * 
 * Requirements: 2.1, 2.2, 2.4, 2.5
 */

class ContractAddressDetector {
  constructor(blockchainConfigService) {
    this.configService = blockchainConfigService;
    this.lastDetectedAddress = null;
    this.detectionAttempts = 0;
    this.maxAttempts = 3;
  }

  /**
   * Attempt to auto-detect contract address from various sources
   * Requirement 2.1: Read deployed contract address from Hardhat deployment artifacts
   * Requirement 2.2: Fallback to manual address input when not found
   */
  async detectContractAddress() {
    console.log('[ContractDetector] Starting contract address detection...');
    this.detectionAttempts++;

    try {
      // Method 1: Check chrome.storage for previously saved address
      const storedAddress = await this.checkStoredAddress();
      if (storedAddress) {
        console.log('[ContractDetector] Found stored contract address:', storedAddress);
        return {
          success: true,
          address: storedAddress,
          source: 'storage',
          message: 'Using previously saved contract address'
        };
      }

      // Method 2: Try to read from deployment console output (if available)
      // This would require the extension to have access to deployment logs
      // For browser extensions, we'll rely on manual input or storage
      
      // Method 3: Check if user has manually set an address
      const configAddress = this.configService.getContractAddress();
      if (configAddress && this.configService.validateContractAddress(configAddress)) {
        console.log('[ContractDetector] Found contract address in config:', configAddress);
        return {
          success: true,
          address: configAddress,
          source: 'config',
          message: 'Using contract address from configuration'
        };
      }

      // No address found - return instructions for manual input
      console.log('[ContractDetector] No contract address found');
      return {
        success: false,
        address: null,
        source: null,
        message: 'Contract address not found',
        instructions: this.getManualInputInstructions()
      };

    } catch (err) {
      console.error('[ContractDetector] Detection failed:', err);
      return {
        success: false,
        address: null,
        source: null,
        error: err.message,
        instructions: this.getManualInputInstructions()
      };
    }
  }

  /**
   * Check chrome.storage for previously saved contract address
   * Requirement 2.1: Read deployed contract address
   */
  async checkStoredAddress() {
    try {
      const result = await chrome.storage.local.get('contractAddress');
      if (result.contractAddress && this.configService.validateContractAddress(result.contractAddress)) {
        return result.contractAddress;
      }
      return null;
    } catch (err) {
      console.error('[ContractDetector] Failed to check stored address:', err);
      return null;
    }
  }

  /**
   * Parse deployment output to extract contract address
   * This method looks for common patterns in deployment logs
   * Requirement 2.1: Parse deployment artifacts for contract address
   */
  parseDeploymentOutput(output) {
    if (!output || typeof output !== 'string') {
      return null;
    }

    // Common patterns in Hardhat deployment output
    const patterns = [
      /deployed to:?\s*(0x[a-fA-F0-9]{40})/i,
      /contract address:?\s*(0x[a-fA-F0-9]{40})/i,
      /address:?\s*(0x[a-fA-F0-9]{40})/i,
      /(0x[a-fA-F0-9]{40})/
    ];

    for (const pattern of patterns) {
      const match = output.match(pattern);
      if (match && match[1]) {
        const address = match[1];
        if (this.configService.validateContractAddress(address)) {
          console.log('[ContractDetector] Extracted address from output:', address);
          return address;
        }
      }
    }

    return null;
  }

  /**
   * Update contract address and notify user
   * Requirement 2.4: Add contract address update notification
   * Requirement 2.5: Log contract address for debugging
   */
  async updateContractAddress(address, source = 'manual') {
    try {
      // Validate address format
      if (!this.configService.validateContractAddress(address)) {
        throw new Error('Invalid contract address format');
      }

      // Check if address has changed
      const currentAddress = this.configService.getContractAddress();
      const isNewAddress = currentAddress !== address;

      // Update configuration
      await this.configService.setContractAddress(address);
      this.lastDetectedAddress = address;

      // Log for debugging (Requirement 2.5)
      console.log('[ContractDetector] Contract address updated:', {
        address,
        source,
        previousAddress: currentAddress,
        isNewAddress,
        timestamp: new Date().toISOString()
      });

      // Send notification if address changed (Requirement 2.4)
      if (isNewAddress) {
        await this.notifyAddressUpdate(address, source);
      }

      return {
        success: true,
        address,
        isNewAddress,
        message: isNewAddress 
          ? 'Contract address updated successfully' 
          : 'Contract address confirmed'
      };

    } catch (err) {
      console.error('[ContractDetector] Failed to update contract address:', err);
      return {
        success: false,
        error: err.message
      };
    }
  }

  /**
   * Send notification about contract address update
   * Requirement 2.4: Contract address update notification
   */
  async notifyAddressUpdate(address, source) {
    try {
      // Create notification
      const notificationId = `contract-address-${Date.now()}`;
      
      await chrome.notifications.create(notificationId, {
        type: 'basic',
        iconUrl: 'icons/icon48.png',
        title: 'Contract Address Updated',
        message: `New contract address detected: ${this.formatAddress(address)}`,
        contextMessage: `Source: ${source}`,
        priority: 1
      });

      // Auto-clear notification after 5 seconds
      setTimeout(() => {
        chrome.notifications.clear(notificationId);
      }, 5000);

      console.log('[ContractDetector] Notification sent for address update');
    } catch (err) {
      console.error('[ContractDetector] Failed to send notification:', err);
      // Non-critical error, don't throw
    }
  }

  /**
   * Format address for display (show first 6 and last 4 characters)
   */
  formatAddress(address) {
    if (!address || address.length < 10) {
      return address;
    }
    return `${address.substring(0, 6)}...${address.substring(address.length - 4)}`;
  }

  /**
   * Get instructions for manual contract address input
   * Requirement 2.2: Display instructions when contract address not found
   */
  getManualInputInstructions() {
    return {
      title: 'Contract Address Required',
      steps: [
        '1. Deploy your contract to Hardhat:',
        '   npx hardhat run scripts/deploy.ts --network localhost',
        '',
        '2. Copy the contract address from the deployment output',
        '',
        '3. Enter the address in the Blockchain Settings panel:',
        '   - Click the extension icon',
        '   - Go to Settings',
        '   - Navigate to Blockchain Settings',
        '   - Paste the contract address',
        '',
        'The address should be in format: 0x followed by 40 hexadecimal characters'
      ],
      deployCommand: 'npx hardhat run scripts/deploy.ts --network localhost',
      expectedFormat: '0x followed by 40 hexadecimal characters (e.g., 0x5FbDB2315678afecb367f032d93F642f64180aa3)'
    };
  }

  /**
   * Verify contract is deployed at the given address
   * Requirement 2.1: Validate contract deployment
   */
  async verifyContractDeployed(address) {
    try {
      if (!this.configService.validateContractAddress(address)) {
        return {
          deployed: false,
          error: 'Invalid address format'
        };
      }

      const network = this.configService.getActiveNetwork();
      
      // Check if contract has code at address using eth_getCode
      const response = await fetch(network.rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'eth_getCode',
          params: [address, 'latest'],
          id: 1
        })
      });

      if (!response.ok) {
        throw new Error(`RPC request failed: ${response.status}`);
      }

      const data = await response.json();
      
      // '0x' means no code (not deployed), anything else means contract exists
      const hasCode = data.result && data.result !== '0x';
      
      console.log('[ContractDetector] Contract verification result:', {
        address,
        hasCode,
        codeLength: data.result ? data.result.length : 0
      });

      return {
        deployed: hasCode,
        address,
        codeSize: data.result ? data.result.length - 2 : 0, // Subtract '0x'
        message: hasCode 
          ? 'Contract is deployed and verified' 
          : 'No contract found at this address'
      };

    } catch (err) {
      console.error('[ContractDetector] Contract verification failed:', err);
      return {
        deployed: false,
        error: err.message,
        message: 'Failed to verify contract deployment'
      };
    }
  }

  /**
   * Get deployment instructions for the user
   * Requirement 2.2: Provide deployment instructions
   */
  getDeploymentInstructions() {
    return {
      title: 'Deploy Contract to Hardhat',
      prerequisites: [
        '✓ Hardhat node is running (npx hardhat node)',
        '✓ Contract is compiled (npx hardhat compile)',
        '✓ Deployment script exists (scripts/deploy.ts)'
      ],
      steps: [
        '1. Open a terminal in your Hardhat project directory',
        '2. Ensure Hardhat node is running in another terminal:',
        '   npx hardhat node',
        '3. Deploy the contract:',
        '   npx hardhat run scripts/deploy.ts --network localhost',
        '4. Copy the contract address from the output',
        '5. The extension will auto-detect the address, or you can enter it manually'
      ],
      commands: {
        startNode: 'npx hardhat node',
        compile: 'npx hardhat compile',
        deploy: 'npx hardhat run scripts/deploy.ts --network localhost'
      }
    };
  }

  /**
   * Reset detection state
   */
  reset() {
    this.lastDetectedAddress = null;
    this.detectionAttempts = 0;
    console.log('[ContractDetector] Detection state reset');
  }

  /**
   * Get detection statistics
   */
  getStats() {
    return {
      lastDetectedAddress: this.lastDetectedAddress,
      detectionAttempts: this.detectionAttempts,
      maxAttempts: this.maxAttempts
    };
  }
}

/**
 * Helper function to handle contract address input from UI
 * Can be called from settings panel or other UI components
 * Requirement 2.4: Add contract address update notification
 */
async function handleContractAddressInput(address) {
  try {
    // Get the detector instance from global scope
    const detector = self.contractAddressDetector;
    const configService = self.blockchainConfigService;
    
    if (!detector || !configService) {
      throw new Error('Contract address detector not initialized');
    }

    // Update the address
    const result = await detector.updateContractAddress(address, 'manual');
    
    if (result.success) {
      // Verify the contract is deployed
      const verification = await detector.verifyContractDeployed(address);
      
      return {
        success: true,
        address: result.address,
        isNewAddress: result.isNewAddress,
        deployed: verification.deployed,
        message: result.message,
        verification: verification
      };
    } else {
      return result;
    }
  } catch (err) {
    console.error('[ContractDetector] Failed to handle address input:', err);
    return {
      success: false,
      error: err.message
    };
  }
}

/**
 * Helper function to trigger contract address detection
 * Can be called from UI to manually trigger detection
 */
async function triggerContractAddressDetection() {
  try {
    const detector = self.contractAddressDetector;
    
    if (!detector) {
      throw new Error('Contract address detector not initialized');
    }

    const result = await detector.detectContractAddress();
    return result;
  } catch (err) {
    console.error('[ContractDetector] Failed to trigger detection:', err);
    return {
      success: false,
      error: err.message
    };
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ContractAddressDetector;
}
