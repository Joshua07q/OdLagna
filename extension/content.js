// Od Lagna Content Script
// Handles wallet connection and page context

// Prevent multiple injections
if (window.odlagnaContentScriptLoaded) {
  console.log('[Content] Already loaded, skipping');
} else {
  window.odlagnaContentScriptLoaded = true;

  // Inject ethers.js into page context first
  const ethersScript = document.createElement('script');
  ethersScript.src = chrome.runtime.getURL('ethers.min.js');
  ethersScript.onload = function () {
    console.log('[Content] Ethers.js loaded in page context');
    this.remove();
    
    // Then inject our script into page context to access window.ethereum
    const script = document.createElement('script');
    script.src = chrome.runtime.getURL('injected.js');
    script.onload = function () {
      console.log('[Content] Injected script loaded');
      this.remove();
    };
    (document.head || document.documentElement).appendChild(script);
  };
  (document.head || document.documentElement).appendChild(ethersScript);

  // Message passing with injected script
  let messageId = 0;
  const pendingMessages = new Map();

  function sendToPage(action, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++messageId;
      pendingMessages.set(id, { resolve, reject });

      window.postMessage({
        type: 'ODLAGNA_REQUEST',
        action,
        id,
        params
      }, '*');

      // Timeout after 30 seconds
      setTimeout(() => {
        if (pendingMessages.has(id)) {
          pendingMessages.delete(id);
          reject(new Error('Request timeout'));
        }
      }, 30000);
    });
  }

  // Listen for responses from injected script
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;

    const { type, id, success, data, error, code } = event.data;

    if (type === 'ODLAGNA_READY') {
      console.log('[Content] Injected script is ready');
      return;
    }

    if (type === 'ODLAGNA_RESPONSE') {
      const pending = pendingMessages.get(id);
      if (pending) {
        pendingMessages.delete(id);
        if (success) {
          pending.resolve(data);
        } else {
          const err = new Error(error);
          err.code = code;
          pending.reject(err);
        }
      }
    }
  });

  // Contract configuration
  const CONTRACT_ADDRESS = '0x5FbDB2315678afecb367f032d93F642f64180aa3';
  const CONTRACT_ABI = [{ "inputs": [], "stateMutability": "nonpayable", "type": "constructor" }, { "anonymous": false, "inputs": [{ "indexed": true, "internalType": "address", "name": "previousOwner", "type": "address" }, { "indexed": true, "internalType": "address", "name": "newOwner", "type": "address" }], "name": "OwnershipTransferStarted", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": true, "internalType": "address", "name": "previousOwner", "type": "address" }, { "indexed": true, "internalType": "address", "name": "newOwner", "type": "address" }], "name": "OwnershipTransferred", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": false, "internalType": "address", "name": "account", "type": "address" }], "name": "Paused", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": true, "internalType": "address", "name": "user", "type": "address" }, { "indexed": true, "internalType": "uint256", "name": "seedId", "type": "uint256" }, { "indexed": false, "internalType": "string", "name": "url", "type": "string" }, { "indexed": false, "internalType": "string", "name": "tag", "type": "string" }, { "indexed": false, "internalType": "uint256", "name": "timestamp", "type": "uint256" }], "name": "SeedAdded", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": true, "internalType": "address", "name": "user", "type": "address" }, { "indexed": true, "internalType": "uint256", "name": "seedId", "type": "uint256" }], "name": "SeedDeleted", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": true, "internalType": "address", "name": "user", "type": "address" }, { "indexed": true, "internalType": "uint256", "name": "seedId", "type": "uint256" }, { "indexed": false, "internalType": "bool", "name": "isPrivate", "type": "bool" }], "name": "SeedPrivacyToggled", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": true, "internalType": "address", "name": "user", "type": "address" }, { "indexed": true, "internalType": "uint256", "name": "seedId", "type": "uint256" }], "name": "SeedUpdated", "type": "event" }, { "anonymous": false, "inputs": [{ "indexed": false, "internalType": "address", "name": "account", "type": "address" }], "name": "Unpaused", "type": "event" }, { "inputs": [], "name": "MAX_IPFS_LENGTH", "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }], "stateMutability": "view", "type": "function" }, { "inputs": [], "name": "MAX_PAGE_SIZE", "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }], "stateMutability": "view", "type": "function" }, { "inputs": [], "name": "MAX_TAG_LENGTH", "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }], "stateMutability": "view", "type": "function" }, { "inputs": [], "name": "MAX_TITLE_LENGTH", "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }], "stateMutability": "view", "type": "function" }, { "inputs": [], "name": "MAX_URL_LENGTH", "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }], "stateMutability": "view", "type": "function" }, { "inputs": [], "name": "acceptOwnership", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [{ "internalType": "string", "name": "url", "type": "string" }, { "internalType": "string", "name": "title", "type": "string" }, { "internalType": "string", "name": "tag", "type": "string" }, { "internalType": "string", "name": "ipfsHash", "type": "string" }, { "internalType": "bool", "name": "isPrivate", "type": "bool" }], "name": "addSeed", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [{ "internalType": "uint256", "name": "seedId", "type": "uint256" }], "name": "deleteSeed", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [{ "internalType": "uint256", "name": "start", "type": "uint256" }, { "internalType": "uint256", "name": "end", "type": "uint256" }], "name": "getMySeeds", "outputs": [{ "components": [{ "internalType": "string", "name": "url", "type": "string" }, { "internalType": "string", "name": "title", "type": "string" }, { "internalType": "uint256", "name": "timestamp", "type": "uint256" }, { "internalType": "string", "name": "tag", "type": "string" }, { "internalType": "string", "name": "ipfsHash", "type": "string" }, { "internalType": "bool", "name": "isPrivate", "type": "bool" }, { "internalType": "bool", "name": "exists", "type": "bool" }], "internalType": "struct OdLagnaSeedStorageFinal.Seed[]", "name": "", "type": "tuple[]" }], "stateMutability": "view", "type": "function" }, { "inputs": [{ "internalType": "address", "name": "user", "type": "address" }, { "internalType": "uint256", "name": "seedId", "type": "uint256" }], "name": "getSeed", "outputs": [{ "components": [{ "internalType": "string", "name": "url", "type": "string" }, { "internalType": "string", "name": "title", "type": "string" }, { "internalType": "uint256", "name": "timestamp", "type": "uint256" }, { "internalType": "string", "name": "tag", "type": "string" }, { "internalType": "string", "name": "ipfsHash", "type": "string" }, { "internalType": "bool", "name": "isPrivate", "type": "bool" }, { "internalType": "bool", "name": "exists", "type": "bool" }], "internalType": "struct OdLagnaSeedStorageFinal.Seed", "name": "", "type": "tuple" }], "stateMutability": "view", "type": "function" }, { "inputs": [{ "internalType": "address", "name": "user", "type": "address" }, { "internalType": "uint256", "name": "start", "type": "uint256" }, { "internalType": "uint256", "name": "end", "type": "uint256" }], "name": "getSeeds", "outputs": [{ "components": [{ "internalType": "string", "name": "url", "type": "string" }, { "internalType": "string", "name": "title", "type": "string" }, { "internalType": "uint256", "name": "timestamp", "type": "uint256" }, { "internalType": "string", "name": "tag", "type": "string" }, { "internalType": "string", "name": "ipfsHash", "type": "string" }, { "internalType": "bool", "name": "isPrivate", "type": "bool" }, { "internalType": "bool", "name": "exists", "type": "bool" }], "internalType": "struct OdLagnaSeedStorageFinal.Seed[]", "name": "", "type": "tuple[]" }], "stateMutability": "view", "type": "function" }, { "inputs": [], "name": "owner", "outputs": [{ "internalType": "address", "name": "", "type": "address" }], "stateMutability": "view", "type": "function" }, { "inputs": [], "name": "pause", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [], "name": "paused", "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }], "stateMutability": "view", "type": "function" }, { "inputs": [], "name": "pendingOwner", "outputs": [{ "internalType": "address", "name": "", "type": "address" }], "stateMutability": "view", "type": "function" }, { "inputs": [], "name": "renounceOwnership", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [{ "internalType": "address", "name": "user", "type": "address" }, { "internalType": "uint256", "name": "seedId", "type": "uint256" }], "name": "seedExists", "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }], "stateMutability": "view", "type": "function" }, { "inputs": [{ "internalType": "uint256", "name": "seedId", "type": "uint256" }, { "internalType": "bool", "name": "isPrivate", "type": "bool" }], "name": "setSeedPrivacy", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [{ "internalType": "address", "name": "newOwner", "type": "address" }], "name": "transferOwnership", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [], "name": "unpause", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [{ "internalType": "uint256", "name": "seedId", "type": "uint256" }, { "internalType": "string", "name": "newUrl", "type": "string" }, { "internalType": "string", "name": "newTitle", "type": "string" }, { "internalType": "string", "name": "newTag", "type": "string" }, { "internalType": "string", "name": "newIpfsHash", "type": "string" }], "name": "updateSeed", "outputs": [], "stateMutability": "nonpayable", "type": "function" }, { "inputs": [{ "internalType": "address", "name": "", "type": "address" }], "name": "userSeedCount", "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }], "stateMutability": "view", "type": "function" }];

  // Listen for messages from popup
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'connectWallet') {
      handleWalletConnect().then(sendResponse);
      return true; // Keep channel open for async response
    }

    if (request.action === 'checkWalletConnection') {
      checkWalletConnection().then(sendResponse);
      return true;
    }

    if (request.action === 'checkBlockchainConnection') {
      handleCheckBlockchainConnection().then(sendResponse);
      return true;
    }

    if (request.action === 'getBlockchainSeeds') {
      handleGetBlockchainSeeds(request.params).then(sendResponse);
      return true;
    }

    if (request.action === 'addBlockchainSeed') {
      handleAddBlockchainSeed(request.params).then(sendResponse);
      return true;
    }

    if (request.action === 'getPageContent') {
      const content = extractPageContent();
      sendResponse({ content });
      return true;
    }
  });

  // Detect MetaMask using injected script
  async function detectMetaMask() {
    console.log('[Content] Checking MetaMask via injected script...');

    try {
      const result = await sendToPage('CHECK_ETHEREUM');
      console.log('[Content] MetaMask check result:', result);
      return result.available ? result : null;
    } catch (err) {
      console.error('[Content] Failed to check MetaMask:', err);
      return null;
    }
  }

  // Handle wallet connection with auto network setup
  async function handleWalletConnect() {
    try {
      console.log('[Content] handleWalletConnect called');

      // Check if MetaMask is available
      const provider = await detectMetaMask();

      if (!provider || !provider.available) {
        console.error('[Content] No Ethereum provider found');
        return {
          success: false,
          error: 'MetaMask not installed. Please install MetaMask extension.'
        };
      }

      console.log('[Content] MetaMask found, requesting accounts...');

      // Request account access via injected script
      const { accounts } = await sendToPage('REQUEST_ACCOUNTS');

      if (!accounts || accounts.length === 0) {
        return {
          success: false,
          error: 'No account selected'
        };
      }

      console.log('[Content] Accounts connected:', accounts[0]);

      // Auto-add and switch to Hardhat network
      try {
        console.log('[Content] Switching to Hardhat network...');
        await sendToPage('SWITCH_CHAIN', {
          chainId: '0x7a69',
          chainConfig: {
            chainId: '0x7a69',
            chainName: 'Hardhat Local',
            nativeCurrency: {
              name: 'Ethereum',
              symbol: 'ETH',
              decimals: 18
            },
            rpcUrls: ['http://127.0.0.1:8545'],
            blockExplorerUrls: null
          }
        });
        console.log('[Content] Network switched successfully');
      } catch (switchError) {
        console.error('[Content] Network switch error:', switchError);
        // Continue anyway
      }

      console.log('[Content] Connection successful');

      return {
        success: true,
        address: accounts[0],
        isMetaMask: provider.isMetaMask || false,
        chainId: '0x7a69'
      };
    } catch (err) {
      console.error('[Content] Wallet connection error:', err);

      // Handle specific error codes
      if (err.code === 4001) {
        return {
          success: false,
          error: 'Connection rejected by user'
        };
      } else if (err.code === -32002) {
        return {
          success: false,
          error: 'Connection request already pending in MetaMask'
        };
      }

      return {
        success: false,
        error: err.message || 'Connection failed'
      };
    }
  }

  // Check if wallet is connected and on correct network
  async function checkWalletConnection() {
    try {
      // Use injected script to check ethereum
      const ethCheck = await sendToPage('CHECK_ETHEREUM');
      if (!ethCheck.available) {
        return { connected: false, error: 'MetaMask not available' };
      }

      const { accounts } = await sendToPage('GET_ACCOUNTS');
      if (!accounts || accounts.length === 0) {
        return { connected: false, error: 'No accounts connected' };
      }

      // Check network
      const { chainId } = await sendToPage('GET_CHAIN_ID');
      if (chainId !== '0x7a69') {
        return {
          connected: true,
          address: accounts[0],
          wrongNetwork: true,
          currentChainId: chainId
        };
      }

      return {
        connected: true,
        address: accounts[0],
        chainId: chainId
      };
    } catch (err) {
      return { connected: false, error: err.message };
    }
  }

  // Get ethers contract instance - use injected script for contract calls
  async function getContract() {
    // Check if ethereum is available via injected script
    const ethCheck = await sendToPage('CHECK_ETHEREUM');
    if (!ethCheck.available) {
      throw new Error('MetaMask not available');
    }

    // Check connection first
    const status = await checkWalletConnection();
    if (!status.connected) {
      throw new Error(status.error || 'Wallet not connected');
    }
    if (status.wrongNetwork) {
      throw new Error(`Wrong network. Please switch to Hardhat Local (chainId: 31337)`);
    }

    // Return a proxy object that uses injected script for all contract operations
    return {
      contract: {
        getMySeeds: async (start, end) => {
          return await sendToPage('CONTRACT_CALL', {
            method: 'getMySeeds',
            params: [start, end]
          });
        },
        addSeed: async (url, title, tag, ipfsHash, isPrivate) => {
          return await sendToPage('CONTRACT_SEND', {
            method: 'addSeed',
            params: [url, title, tag, ipfsHash, isPrivate]
          });
        }
      }
    };
  }

  // Get blockchain seeds using ethers.js
  async function handleGetBlockchainSeeds(params) {
    try {
      const { contract } = await getContract();
      const { start = 0, end = 10 } = params;

      console.log('[Content] Getting seeds from blockchain...');
      const seeds = await contract.getMySeeds(start, end);

      // Seeds are already formatted by injected script
      const formattedSeeds = seeds.filter(seed => seed.exists).map(seed => ({
        url: seed.url,
        title: seed.title,
        timestamp: seed.timestamp,
        tag: seed.tag,
        ipfsHash: seed.ipfsHash,
        isPrivate: seed.isPrivate,
        exists: seed.exists
      }));

      return {
        success: true,
        seeds: formattedSeeds
      };
    } catch (err) {
      console.error('[Content] Error getting blockchain seeds:', err);
      return {
        success: false,
        error: err.message || 'Failed to get seeds'
      };
    }
  }

  // Add seed to blockchain using ethers.js
  async function handleAddBlockchainSeed(params) {
    try {
      const { contract } = await getContract();
      const { url, title, tag = '', ipfsHash = '', isPrivate = false } = params;

      console.log('[Content] Adding seed to blockchain:', { url, title });

      const result = await contract.addSeed(url, title, tag, ipfsHash, isPrivate);
      console.log('[Content] Transaction confirmed:', result.txHash);

      return {
        success: true,
        txHash: result.txHash
      };
    } catch (err) {
      console.error('[Content] Error adding blockchain seed:', err);
      return {
        success: false,
        error: err.message || 'Failed to add seed'
      };
    }
  }

  // Check if blockchain connection is available
  async function handleCheckBlockchainConnection() {
    try {
      // Check via injected script
      const ethCheck = await sendToPage('CHECK_ETHEREUM');
      if (!ethCheck.available) {
        return {
          success: true,
          connected: false,
          error: 'MetaMask not available'
        };
      }

      // Check if we have accounts
      const { accounts } = await sendToPage('GET_ACCOUNTS');
      const connected = accounts && accounts.length > 0;

      console.log('[Content] Blockchain connection check:', connected);

      return {
        success: true,
        connected: connected,
        address: connected ? accounts[0] : null
      };
    } catch (err) {
      console.error('[Content] Error checking blockchain connection:', err);
      return {
        success: false,
        connected: false,
        error: err.message || 'Failed to check connection'
      };
    }
  }

  // Mark as loaded
  console.log('[Content] Od Lagna content script loaded successfully');
}

// Extract page content for AI processing
function extractPageContent() {
  try {
    // Remove script, style, and other non-content elements
    const clone = document.body.cloneNode(true);
    const elementsToRemove = clone.querySelectorAll('script, style, noscript, iframe, nav, header, footer, aside');
    elementsToRemove.forEach(el => el.remove());

    // Get text content
    let text = clone.innerText || clone.textContent || '';

    // Clean up whitespace
    text = text.replace(/\s+/g, ' ').trim();

    // Limit to first 3000 characters to avoid token limits
    if (text.length > 3000) {
      text = text.substring(0, 3000) + '...';
    }

    return text;
  } catch (err) {
    console.error('[Content] Error extracting page content:', err);
    return '';
  }
}
