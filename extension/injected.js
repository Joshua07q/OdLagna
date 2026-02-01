// Injected script that runs in page context to access window.ethereum
(function() {
  console.log('[Injected] Script loaded in page context');
  console.log('[Injected] window.ethereum available:', !!window.ethereum);

  // Listen for messages from content script
  window.addEventListener('message', async (event) => {
    // Only accept messages from same origin
    if (event.source !== window) return;
    
    const { type, action, id, params } = event.data;
    if (type !== 'ODLAGNA_REQUEST') return;

    console.log('[Injected] Received request:', action);

    try {
      let response;

      switch (action) {
        case 'CHECK_ETHEREUM':
          console.log('[Injected] Checking Ethereum provider availability...');
          response = {
            available: !!window.ethereum,
            isMetaMask: window.ethereum?.isMetaMask || false
          };
          console.log('[Injected] Ethereum provider check result:', response);
          break;

        case 'REQUEST_ACCOUNTS':
          if (!window.ethereum) {
            throw new Error('MetaMask not available');
          }
          console.log('[Injected] Requesting account access...');
          try {
            const accounts = await window.ethereum.request({ 
              method: 'eth_requestAccounts' 
            });
            console.log('[Injected] Account access granted, accounts:', accounts.length);
            response = { accounts };
          } catch (accountError) {
            console.error('[Injected] Account request error:', accountError);
            if (accountError.code === 4001) {
              throw new Error('User rejected account access request');
            }
            throw accountError;
          }
          break;

        case 'SWITCH_CHAIN':
          if (!window.ethereum) {
            throw new Error('MetaMask not available');
          }
          console.log('[Injected] Attempting to switch to chain:', params.chainId);
          try {
            await window.ethereum.request({
              method: 'wallet_switchEthereumChain',
              params: [{ chainId: params.chainId }]
            });
            console.log('[Injected] Successfully switched to chain:', params.chainId);
            response = { success: true };
          } catch (switchError) {
            console.log('[Injected] Switch chain error:', switchError.code, switchError.message);
            
            // Handle specific error codes
            if (switchError.code === 4902) {
              // Chain not added to MetaMask, try to add it
              console.log('[Injected] Chain not added, attempting to add chain...');
              try {
                const chainConfig = {
                  chainId: params.chainId,
                  chainName: params.chainName || 'Unknown Network',
                  rpcUrls: [params.rpcUrl],
                  nativeCurrency: params.currency || {
                    name: 'ETH',
                    symbol: 'ETH',
                    decimals: 18
                  }
                };
                
                await window.ethereum.request({
                  method: 'wallet_addEthereumChain',
                  params: [chainConfig]
                });
                console.log('[Injected] Successfully added and switched to chain:', params.chainId);
                response = { success: true, added: true };
              } catch (addError) {
                console.error('[Injected] Failed to add chain:', addError);
                if (addError.code === 4001) {
                  throw new Error('User rejected adding the network');
                }
                throw addError;
              }
            } else if (switchError.code === 4001) {
              // User rejected the request
              console.log('[Injected] User rejected network switch');
              throw new Error('User rejected network switch');
            } else {
              // Other error
              throw switchError;
            }
          }
          break;

        case 'GET_CHAIN_ID':
          if (!window.ethereum) {
            throw new Error('MetaMask not available');
          }
          console.log('[Injected] Getting current chain ID...');
          const chainId = await window.ethereum.request({ method: 'eth_chainId' });
          console.log('[Injected] Current chain ID:', chainId);
          response = { chainId };
          break;

        case 'GET_ACCOUNTS':
          if (!window.ethereum) {
            throw new Error('MetaMask not available');
          }
          const currentAccounts = await window.ethereum.request({ method: 'eth_accounts' });
          response = { accounts: currentAccounts };
          break;

        case 'PROVIDER_REQUEST':
          if (!window.ethereum) {
            throw new Error('MetaMask not available');
          }
          // Forward any provider request to window.ethereum
          const result = await window.ethereum.request({
            method: params.method,
            params: params.params
          });
          response = { result };
          break;

        case 'CONTRACT_CALL':
        case 'CONTRACT_SEND':
          if (!window.ethereum) {
            throw new Error('MetaMask not available');
          }
          // Load ethers if not already loaded
          if (typeof ethers === 'undefined') {
            throw new Error('Ethers.js not loaded');
          }
          
          const CONTRACT_ADDRESS = '0x5FbDB2315678afecb367f032d93F642f64180aa3';
          const CONTRACT_ABI = [{"inputs":[],"stateMutability":"nonpayable","type":"constructor"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"address","name":"previousOwner","type":"address"},{"indexed":true,"internalType":"address","name":"newOwner","type":"address"}],"name":"OwnershipTransferStarted","type":"event"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"address","name":"previousOwner","type":"address"},{"indexed":true,"internalType":"address","name":"newOwner","type":"address"}],"name":"OwnershipTransferred","type":"event"},{"anonymous":false,"inputs":[{"indexed":false,"internalType":"address","name":"account","type":"address"}],"name":"Paused","type":"event"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"address","name":"user","type":"address"},{"indexed":true,"internalType":"uint256","name":"seedId","type":"uint256"},{"indexed":false,"internalType":"string","name":"url","type":"string"},{"indexed":false,"internalType":"string","name":"tag","type":"string"},{"indexed":false,"internalType":"uint256","name":"timestamp","type":"uint256"}],"name":"SeedAdded","type":"event"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"address","name":"user","type":"address"},{"indexed":true,"internalType":"uint256","name":"seedId","type":"uint256"}],"name":"SeedDeleted","type":"event"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"address","name":"user","type":"address"},{"indexed":true,"internalType":"uint256","name":"seedId","type":"uint256"},{"indexed":false,"internalType":"bool","name":"isPrivate","type":"bool"}],"name":"SeedPrivacyToggled","type":"event"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"address","name":"user","type":"address"},{"indexed":true,"internalType":"uint256","name":"seedId","type":"uint256"}],"name":"SeedUpdated","type":"event"},{"anonymous":false,"inputs":[{"indexed":false,"internalType":"address","name":"account","type":"address"}],"name":"Unpaused","type":"event"},{"inputs":[],"name":"MAX_IPFS_LENGTH","outputs":[{"internalType":"uint256","name":"","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[],"name":"MAX_PAGE_SIZE","outputs":[{"internalType":"uint256","name":"","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[],"name":"MAX_TAG_LENGTH","outputs":[{"internalType":"uint256","name":"","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[],"name":"MAX_TITLE_LENGTH","outputs":[{"internalType":"uint256","name":"","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[],"name":"MAX_URL_LENGTH","outputs":[{"internalType":"uint256","name":"","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[],"name":"acceptOwnership","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[{"internalType":"string","name":"url","type":"string"},{"internalType":"string","name":"title","type":"string"},{"internalType":"string","name":"tag","type":"string"},{"internalType":"string","name":"ipfsHash","type":"string"},{"internalType":"bool","name":"isPrivate","type":"bool"}],"name":"addSeed","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[{"internalType":"uint256","name":"seedId","type":"uint256"}],"name":"deleteSeed","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[{"internalType":"uint256","name":"start","type":"uint256"},{"internalType":"uint256","name":"end","type":"uint256"}],"name":"getMySeeds","outputs":[{"components":[{"internalType":"string","name":"url","type":"string"},{"internalType":"string","name":"title","type":"string"},{"internalType":"uint256","name":"timestamp","type":"uint256"},{"internalType":"string","name":"tag","type":"string"},{"internalType":"string","name":"ipfsHash","type":"string"},{"internalType":"bool","name":"isPrivate","type":"bool"},{"internalType":"bool","name":"exists","type":"bool"}],"internalType":"struct OdLagnaSeedStorageFinal.Seed[]","name":"","type":"tuple[]"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"address","name":"user","type":"address"},{"internalType":"uint256","name":"seedId","type":"uint256"}],"name":"getSeed","outputs":[{"components":[{"internalType":"string","name":"url","type":"string"},{"internalType":"string","name":"title","type":"string"},{"internalType":"uint256","name":"timestamp","type":"uint256"},{"internalType":"string","name":"tag","type":"string"},{"internalType":"string","name":"ipfsHash","type":"string"},{"internalType":"bool","name":"isPrivate","type":"bool"},{"internalType":"bool","name":"exists","type":"bool"}],"internalType":"struct OdLagnaSeedStorageFinal.Seed","name":"","type":"tuple"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"address","name":"user","type":"address"},{"internalType":"uint256","name":"start","type":"uint256"},{"internalType":"uint256","name":"end","type":"uint256"}],"name":"getSeeds","outputs":[{"components":[{"internalType":"string","name":"url","type":"string"},{"internalType":"string","name":"title","type":"string"},{"internalType":"uint256","name":"timestamp","type":"uint256"},{"internalType":"string","name":"tag","type":"string"},{"internalType":"string","name":"ipfsHash","type":"string"},{"internalType":"bool","name":"isPrivate","type":"bool"},{"internalType":"bool","name":"exists","type":"bool"}],"internalType":"struct OdLagnaSeedStorageFinal.Seed[]","name":"","type":"tuple[]"}],"stateMutability":"view","type":"function"},{"inputs":[],"name":"owner","outputs":[{"internalType":"address","name":"","type":"address"}],"stateMutability":"view","type":"function"},{"inputs":[],"name":"pause","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[],"name":"paused","outputs":[{"internalType":"bool","name":"","type":"bool"}],"stateMutability":"view","type":"function"},{"inputs":[],"name":"pendingOwner","outputs":[{"internalType":"address","name":"","type":"address"}],"stateMutability":"view","type":"function"},{"inputs":[],"name":"renounceOwnership","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[{"internalType":"address","name":"user","type":"address"},{"internalType":"uint256","name":"seedId","type":"uint256"}],"name":"seedExists","outputs":[{"internalType":"bool","name":"","type":"bool"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"uint256","name":"seedId","type":"uint256"},{"internalType":"bool","name":"isPrivate","type":"bool"}],"name":"setSeedPrivacy","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[{"internalType":"address","name":"newOwner","type":"address"}],"name":"transferOwnership","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[],"name":"unpause","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[{"internalType":"uint256","name":"seedId","type":"uint256"},{"internalType":"string","name":"newUrl","type":"string"},{"internalType":"string","name":"newTitle","type":"string"},{"internalType":"string","name":"newTag","type":"string"},{"internalType":"string","name":"newIpfsHash","type":"string"}],"name":"updateSeed","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[{"internalType":"address","name":"","type":"address"}],"name":"userSeedCount","outputs":[{"internalType":"uint256","name":"","type":"uint256"}],"stateMutability":"view","type":"function"}];
          
          const provider = new ethers.BrowserProvider(window.ethereum);
          const signer = await provider.getSigner();
          const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
          
          if (action === 'CONTRACT_CALL') {
            // Read-only call
            const callResult = await contract[params.method](...params.params);
            // Convert BigInt to string for JSON serialization
            const formatted = Array.isArray(callResult) ? callResult.map(item => {
              if (typeof item === 'object') {
                const obj = {};
                for (const key in item) {
                  obj[key] = typeof item[key] === 'bigint' ? item[key].toString() : item[key];
                }
                return obj;
              }
              return typeof item === 'bigint' ? item.toString() : item;
            }) : callResult;
            response = { result: formatted };
          } else {
            // Transaction
            const tx = await contract[params.method](...params.params);
            await tx.wait();
            response = { txHash: tx.hash };
          }
          break;

        default:
          throw new Error('Unknown action: ' + action);
      }

      // Send success response
      window.postMessage({
        type: 'ODLAGNA_RESPONSE',
        id,
        success: true,
        data: response
      }, '*');

    } catch (error) {
      console.error('[Injected] Error handling action:', action, error);
      console.error('[Injected] Error details:', {
        message: error.message,
        code: error.code,
        data: error.data
      });
      
      // Send error response with detailed information
      window.postMessage({
        type: 'ODLAGNA_RESPONSE',
        id,
        success: false,
        error: error.message,
        code: error.code,
        data: error.data
      }, '*');
    }
  });

  // Notify content script that injected script is ready
  window.postMessage({ type: 'ODLAGNA_READY' }, '*');
  console.log('[Injected] Ready to handle requests');
})();
