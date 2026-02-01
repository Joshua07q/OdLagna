/**
 * Connection Validator
 * 
 * Validates all blockchain connection prerequisites including MetaMask availability,
 * Hardhat node health, network compatibility, and contract deployment.
 * 
 * Requirements: 3.1, 3.2, 3.3, 3.4, 1.4
 */

class ConnectionValidator {
  constructor(configService) {
    this.configService = configService;
  }

  /**
   * Validate all blockchain connection prerequisites
   * Requirements: 3.1, 3.2, 3.3, 3.4, 1.4
   * 
   * @returns {Promise<Object>} Validation results with status and error messages
   */
  async validateAll() {
    const results = {
      metamaskInstalled: false,
      hardhatRunning: false,
      correctNetwork: false,
      contractDeployed: false,
      errors: [],
      warnings: []
    };

    console.log('[ConnectionValidator] Starting validation...');

    // Check MetaMask (Requirement 3.1)
    results.metamaskInstalled = await this.checkMetaMask();
    if (!results.metamaskInstalled) {
      results.errors.push({
        code: 'NO_METAMASK',
        message: 'MetaMask is not installed',
        action: 'Install MetaMask from https://metamask.io'
      });
      console.log('[ConnectionValidator] MetaMask not installed, cannot proceed with other checks');
      return results; // Can't proceed without MetaMask
    }

    // Check Hardhat node (Requirement 3.3)
    results.hardhatRunning = await this.configService.detectHardhatNode();
    if (!results.hardhatRunning) {
      results.errors.push({
        code: 'HARDHAT_NOT_RUNNING',
        message: 'Hardhat node is not running',
        action: 'Run: npx hardhat node'
      });
    }

    // Check network (Requirement 3.2)
    const networkCheck = await this.checkNetwork();
    results.correctNetwork = networkCheck.correct;
    if (!networkCheck.correct) {
      results.errors.push({
        code: 'WRONG_NETWORK',
        message: `Connected to ${networkCheck.current}, need ${networkCheck.expected}`,
        action: 'Click "Switch Network" button or switch manually in MetaMask'
      });
    }

    // Check contract (Requirement 3.4)
    const contractAddress = this.configService.getContractAddress();
    if (!contractAddress) {
      results.warnings.push({
        code: 'NO_CONTRACT_ADDRESS',
        message: 'Contract address not configured',
        action: 'Deploy contract and set address in settings'
      });
    } else {
      results.contractDeployed = await this.verifyContractDeployed(contractAddress);
      if (!results.contractDeployed) {
        results.errors.push({
          code: 'CONTRACT_NOT_DEPLOYED',
          message: 'Contract not found at configured address',
          action: 'Deploy contract with: npx hardhat run scripts/deploy.js --network localhost'
        });
      }
    }

    console.log('[ConnectionValidator] Validation complete:', results);
    return results;
  }

  /**
   * Check if MetaMask is installed and available
   * Requirement 3.1: MetaMask availability check
   * 
   * @returns {Promise<boolean>} True if MetaMask is available
   */
  async checkMetaMask() {
    return new Promise((resolve) => {
      chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
        if (!tabs || !tabs[0]) {
          console.log('[ConnectionValidator] No active tab found');
          resolve(false);
          return;
        }

        try {
          const response = await chrome.tabs.sendMessage(tabs[0].id, {
            type: 'ODLAGNA_REQUEST',
            action: 'CHECK_ETHEREUM'
          });
          
          const available = response && response.available;
          console.log('[ConnectionValidator] MetaMask check result:', available);
          resolve(available);
        } catch (err) {
          console.log('[ConnectionValidator] MetaMask check failed:', err.message);
          resolve(false);
        }
      });
    });
  }

  /**
   * Check if connected to the correct network
   * Requirement 3.2: Network compatibility verification
   * 
   * @returns {Promise<Object>} Network check result with correct status and network names
   */
  async checkNetwork() {
    const expected = this.configService.getActiveNetwork();
    const current = await this.getCurrentNetwork();
    
    const result = {
      correct: current.chainId === expected.chainId,
      current: current.name || current.chainId || 'Unknown',
      expected: expected.name
    };
    
    console.log('[ConnectionValidator] Network check:', result);
    return result;
  }

  /**
   * Get the current network from MetaMask
   * 
   * @returns {Promise<Object>} Current network information
   */
  async getCurrentNetwork() {
    return new Promise((resolve) => {
      chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
        if (!tabs || !tabs[0]) {
          console.log('[ConnectionValidator] No active tab for network check');
          resolve({ chainId: null, name: null });
          return;
        }

        try {
          const response = await chrome.tabs.sendMessage(tabs[0].id, {
            type: 'ODLAGNA_REQUEST',
            action: 'GET_CHAIN_ID'
          });
          
          if (response && response.chainId) {
            console.log('[ConnectionValidator] Current network:', response);
            resolve({
              chainId: response.chainId,
              name: response.networkName || null
            });
          } else {
            resolve({ chainId: null, name: null });
          }
        } catch (err) {
          console.log('[ConnectionValidator] Failed to get current network:', err.message);
          resolve({ chainId: null, name: null });
        }
      });
    });
  }

  /**
   * Verify that a contract is deployed at the given address
   * Requirement 3.4: Contract deployment verification via eth_getCode
   * 
   * @param {string} address - Contract address to verify
   * @returns {Promise<boolean>} True if contract is deployed
   */
  async verifyContractDeployed(address) {
    try {
      console.log('[ConnectionValidator] Verifying contract at:', address);
      
      const network = this.configService.getActiveNetwork();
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
      
      if (response.ok) {
        const data = await response.json();
        // '0x' means no code (not deployed), anything else means contract exists
        const isDeployed = data.result && data.result !== '0x';
        console.log('[ConnectionValidator] Contract verification result:', {
          address,
          code: data.result,
          isDeployed
        });
        return isDeployed;
      }
      
      console.log('[ConnectionValidator] Contract verification request failed');
      return false;
    } catch (err) {
      console.error('[ConnectionValidator] Contract verification error:', err);
      return false;
    }
  }

  /**
   * Validate a specific prerequisite
   * 
   * @param {string} prerequisite - One of: 'metamask', 'hardhat', 'network', 'contract'
   * @returns {Promise<Object>} Validation result for the specific prerequisite
   */
  async validatePrerequisite(prerequisite) {
    console.log('[ConnectionValidator] Validating prerequisite:', prerequisite);
    
    switch (prerequisite) {
      case 'metamask':
        const metamaskInstalled = await this.checkMetaMask();
        return {
          valid: metamaskInstalled,
          error: metamaskInstalled ? null : {
            code: 'NO_METAMASK',
            message: 'MetaMask is not installed',
            action: 'Install MetaMask from https://metamask.io'
          }
        };
        
      case 'hardhat':
        const hardhatRunning = await this.configService.detectHardhatNode();
        return {
          valid: hardhatRunning,
          error: hardhatRunning ? null : {
            code: 'HARDHAT_NOT_RUNNING',
            message: 'Hardhat node is not running',
            action: 'Run: npx hardhat node'
          }
        };
        
      case 'network':
        const networkCheck = await this.checkNetwork();
        return {
          valid: networkCheck.correct,
          error: networkCheck.correct ? null : {
            code: 'WRONG_NETWORK',
            message: `Connected to ${networkCheck.current}, need ${networkCheck.expected}`,
            action: 'Click "Switch Network" button or switch manually in MetaMask'
          }
        };
        
      case 'contract':
        const contractAddress = this.configService.getContractAddress();
        if (!contractAddress) {
          return {
            valid: false,
            error: {
              code: 'NO_CONTRACT_ADDRESS',
              message: 'Contract address not configured',
              action: 'Deploy contract and set address in settings'
            }
          };
        }
        
        const contractDeployed = await this.verifyContractDeployed(contractAddress);
        return {
          valid: contractDeployed,
          error: contractDeployed ? null : {
            code: 'CONTRACT_NOT_DEPLOYED',
            message: 'Contract not found at configured address',
            action: 'Deploy contract with: npx hardhat run scripts/deploy.js --network localhost'
          }
        };
        
      default:
        return {
          valid: false,
          error: {
            code: 'UNKNOWN_PREREQUISITE',
            message: `Unknown prerequisite: ${prerequisite}`,
            action: 'Use one of: metamask, hardhat, network, contract'
          }
        };
    }
  }

  /**
   * Get a summary of validation results as a human-readable string
   * 
   * @param {Object} results - Validation results from validateAll()
   * @returns {string} Human-readable summary
   */
  getValidationSummary(results) {
    const lines = [];
    
    lines.push('Connection Validation Summary:');
    lines.push(`✓ MetaMask: ${results.metamaskInstalled ? 'Installed' : 'Not Installed'}`);
    lines.push(`✓ Hardhat Node: ${results.hardhatRunning ? 'Running' : 'Not Running'}`);
    lines.push(`✓ Network: ${results.correctNetwork ? 'Correct' : 'Wrong Network'}`);
    lines.push(`✓ Contract: ${results.contractDeployed ? 'Deployed' : 'Not Deployed'}`);
    
    if (results.errors.length > 0) {
      lines.push('\nErrors:');
      results.errors.forEach(err => {
        lines.push(`  - ${err.message}`);
        lines.push(`    Action: ${err.action}`);
      });
    }
    
    if (results.warnings.length > 0) {
      lines.push('\nWarnings:');
      results.warnings.forEach(warn => {
        lines.push(`  - ${warn.message}`);
        lines.push(`    Action: ${warn.action}`);
      });
    }
    
    return lines.join('\n');
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ConnectionValidator;
}
