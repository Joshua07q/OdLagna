// Blockchain Service for Od Lagna using Web3.js and the OdLagnaSeedStorageFinal contract
class BlockchainService {
    constructor() {
        this.web3 = null;
        this.contract = null;
        this.initialized = false;
        this.contractAddress = '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512'; // Local Hardhat deployment
        this.MAX_PAGE_SIZE = 100;
        this.contractABI = [
    {
        "inputs":  [

                   ],
        "stateMutability":  "nonpayable",
        "type":  "constructor"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "previousOwner",
                           "type":  "address"
                       },
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "newOwner",
                           "type":  "address"
                       }
                   ],
        "name":  "OwnershipTransferStarted",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "previousOwner",
                           "type":  "address"
                       },
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "newOwner",
                           "type":  "address"
                       }
                   ],
        "name":  "OwnershipTransferred",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  false,
                           "internalType":  "address",
                           "name":  "account",
                           "type":  "address"
                       }
                   ],
        "name":  "Paused",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "user",
                           "type":  "address"
                       },
                       {
                           "indexed":  true,
                           "internalType":  "uint256",
                           "name":  "seedId",
                           "type":  "uint256"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "string",
                           "name":  "url",
                           "type":  "string"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "string",
                           "name":  "tag",
                           "type":  "string"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "uint256",
                           "name":  "timestamp",
                           "type":  "uint256"
                       }
                   ],
        "name":  "SeedAdded",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "user",
                           "type":  "address"
                       },
                       {
                           "indexed":  true,
                           "internalType":  "uint256",
                           "name":  "seedId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "SeedDeleted",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "user",
                           "type":  "address"
                       },
                       {
                           "indexed":  true,
                           "internalType":  "uint256",
                           "name":  "seedId",
                           "type":  "uint256"
                       },
                       {
                           "indexed":  false,
                           "internalType":  "bool",
                           "name":  "isPrivate",
                           "type":  "bool"
                       }
                   ],
        "name":  "SeedPrivacyToggled",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  true,
                           "internalType":  "address",
                           "name":  "user",
                           "type":  "address"
                       },
                       {
                           "indexed":  true,
                           "internalType":  "uint256",
                           "name":  "seedId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "SeedUpdated",
        "type":  "event"
    },
    {
        "anonymous":  false,
        "inputs":  [
                       {
                           "indexed":  false,
                           "internalType":  "address",
                           "name":  "account",
                           "type":  "address"
                       }
                   ],
        "name":  "Unpaused",
        "type":  "event"
    },
    {
        "inputs":  [

                   ],
        "name":  "MAX_IPFS_LENGTH",
        "outputs":  [
                        {
                            "internalType":  "uint256",
                            "name":  "",
                            "type":  "uint256"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "MAX_PAGE_SIZE",
        "outputs":  [
                        {
                            "internalType":  "uint256",
                            "name":  "",
                            "type":  "uint256"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "MAX_TAG_LENGTH",
        "outputs":  [
                        {
                            "internalType":  "uint256",
                            "name":  "",
                            "type":  "uint256"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "MAX_TITLE_LENGTH",
        "outputs":  [
                        {
                            "internalType":  "uint256",
                            "name":  "",
                            "type":  "uint256"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "MAX_URL_LENGTH",
        "outputs":  [
                        {
                            "internalType":  "uint256",
                            "name":  "",
                            "type":  "uint256"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "acceptOwnership",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "string",
                           "name":  "url",
                           "type":  "string"
                       },
                       {
                           "internalType":  "string",
                           "name":  "title",
                           "type":  "string"
                       },
                       {
                           "internalType":  "string",
                           "name":  "tag",
                           "type":  "string"
                       },
                       {
                           "internalType":  "string",
                           "name":  "ipfsHash",
                           "type":  "string"
                       },
                       {
                           "internalType":  "bool",
                           "name":  "isPrivate",
                           "type":  "bool"
                       }
                   ],
        "name":  "addSeed",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "seedId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "deleteSeed",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "start",
                           "type":  "uint256"
                       },
                       {
                           "internalType":  "uint256",
                           "name":  "end",
                           "type":  "uint256"
                       }
                   ],
        "name":  "getMySeeds",
        "outputs":  [
                        {
                            "components":  [
                                               {
                                                   "internalType":  "string",
                                                   "name":  "url",
                                                   "type":  "string"
                                               },
                                               {
                                                   "internalType":  "string",
                                                   "name":  "title",
                                                   "type":  "string"
                                               },
                                               {
                                                   "internalType":  "uint256",
                                                   "name":  "timestamp",
                                                   "type":  "uint256"
                                               },
                                               {
                                                   "internalType":  "string",
                                                   "name":  "tag",
                                                   "type":  "string"
                                               },
                                               {
                                                   "internalType":  "string",
                                                   "name":  "ipfsHash",
                                                   "type":  "string"
                                               },
                                               {
                                                   "internalType":  "bool",
                                                   "name":  "isPrivate",
                                                   "type":  "bool"
                                               },
                                               {
                                                   "internalType":  "bool",
                                                   "name":  "exists",
                                                   "type":  "bool"
                                               }
                                           ],
                            "internalType":  "struct OdLagnaSeedStorageFinal.Seed[]",
                            "name":  "",
                            "type":  "tuple[]"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "address",
                           "name":  "user",
                           "type":  "address"
                       },
                       {
                           "internalType":  "uint256",
                           "name":  "seedId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "getSeed",
        "outputs":  [
                        {
                            "components":  [
                                               {
                                                   "internalType":  "string",
                                                   "name":  "url",
                                                   "type":  "string"
                                               },
                                               {
                                                   "internalType":  "string",
                                                   "name":  "title",
                                                   "type":  "string"
                                               },
                                               {
                                                   "internalType":  "uint256",
                                                   "name":  "timestamp",
                                                   "type":  "uint256"
                                               },
                                               {
                                                   "internalType":  "string",
                                                   "name":  "tag",
                                                   "type":  "string"
                                               },
                                               {
                                                   "internalType":  "string",
                                                   "name":  "ipfsHash",
                                                   "type":  "string"
                                               },
                                               {
                                                   "internalType":  "bool",
                                                   "name":  "isPrivate",
                                                   "type":  "bool"
                                               },
                                               {
                                                   "internalType":  "bool",
                                                   "name":  "exists",
                                                   "type":  "bool"
                                               }
                                           ],
                            "internalType":  "struct OdLagnaSeedStorageFinal.Seed",
                            "name":  "",
                            "type":  "tuple"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "address",
                           "name":  "user",
                           "type":  "address"
                       },
                       {
                           "internalType":  "uint256",
                           "name":  "start",
                           "type":  "uint256"
                       },
                       {
                           "internalType":  "uint256",
                           "name":  "end",
                           "type":  "uint256"
                       }
                   ],
        "name":  "getSeeds",
        "outputs":  [
                        {
                            "components":  [
                                               {
                                                   "internalType":  "string",
                                                   "name":  "url",
                                                   "type":  "string"
                                               },
                                               {
                                                   "internalType":  "string",
                                                   "name":  "title",
                                                   "type":  "string"
                                               },
                                               {
                                                   "internalType":  "uint256",
                                                   "name":  "timestamp",
                                                   "type":  "uint256"
                                               },
                                               {
                                                   "internalType":  "string",
                                                   "name":  "tag",
                                                   "type":  "string"
                                               },
                                               {
                                                   "internalType":  "string",
                                                   "name":  "ipfsHash",
                                                   "type":  "string"
                                               },
                                               {
                                                   "internalType":  "bool",
                                                   "name":  "isPrivate",
                                                   "type":  "bool"
                                               },
                                               {
                                                   "internalType":  "bool",
                                                   "name":  "exists",
                                                   "type":  "bool"
                                               }
                                           ],
                            "internalType":  "struct OdLagnaSeedStorageFinal.Seed[]",
                            "name":  "",
                            "type":  "tuple[]"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "owner",
        "outputs":  [
                        {
                            "internalType":  "address",
                            "name":  "",
                            "type":  "address"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "pause",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "paused",
        "outputs":  [
                        {
                            "internalType":  "bool",
                            "name":  "",
                            "type":  "bool"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "pendingOwner",
        "outputs":  [
                        {
                            "internalType":  "address",
                            "name":  "",
                            "type":  "address"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "renounceOwnership",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "address",
                           "name":  "user",
                           "type":  "address"
                       },
                       {
                           "internalType":  "uint256",
                           "name":  "seedId",
                           "type":  "uint256"
                       }
                   ],
        "name":  "seedExists",
        "outputs":  [
                        {
                            "internalType":  "bool",
                            "name":  "",
                            "type":  "bool"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "seedId",
                           "type":  "uint256"
                       },
                       {
                           "internalType":  "bool",
                           "name":  "isPrivate",
                           "type":  "bool"
                       }
                   ],
        "name":  "setSeedPrivacy",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "address",
                           "name":  "newOwner",
                           "type":  "address"
                       }
                   ],
        "name":  "transferOwnership",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [

                   ],
        "name":  "unpause",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "uint256",
                           "name":  "seedId",
                           "type":  "uint256"
                       },
                       {
                           "internalType":  "string",
                           "name":  "newUrl",
                           "type":  "string"
                       },
                       {
                           "internalType":  "string",
                           "name":  "newTitle",
                           "type":  "string"
                       },
                       {
                           "internalType":  "string",
                           "name":  "newTag",
                           "type":  "string"
                       },
                       {
                           "internalType":  "string",
                           "name":  "newIpfsHash",
                           "type":  "string"
                       }
                   ],
        "name":  "updateSeed",
        "outputs":  [

                    ],
        "stateMutability":  "nonpayable",
        "type":  "function"
    },
    {
        "inputs":  [
                       {
                           "internalType":  "address",
                           "name":  "",
                           "type":  "address"
                       }
                   ],
        "name":  "userSeedCount",
        "outputs":  [
                        {
                            "internalType":  "uint256",
                            "name":  "",
                            "type":  "uint256"
                        }
                    ],
        "stateMutability":  "view",
        "type":  "function"
    }
]
;

    async initialize() {
        console.log('[blockchain-service] initialize() start');
        if (typeof window.ethereum === 'undefined') {
            console.error('[blockchain-service] window.ethereum is undefined (MetaMask not installed)');
            throw new Error('MetaMask not installed. Please install MetaMask from metamask.io to use blockchain features.');
        }

        try {
            console.log('[blockchain-service] creating Web3 with window.ethereum');
            this.web3 = new Web3(window.ethereum);
            console.log('[blockchain-service] requesting accounts from provider');
            const accountsRequest = await window.ethereum.request({ method: 'eth_requestAccounts' });
            console.log('[blockchain-service] accounts request returned:', accountsRequest);
            this.contract = new this.web3.eth.Contract(this.contractABI, this.contractAddress);
            console.log('[blockchain-service] contract instance created at', this.contractAddress);
            this.initialized = true;

            // Listen for account changes
            window.ethereum.on('accountsChanged', (accounts) => {
                console.log('[blockchain-service] accountsChanged event:', accounts);
                if (accounts.length > 0) {
                    chrome.storage.local.set({ odlagnaWallet: accounts[0] });
                } else {
                    chrome.storage.local.remove('odlagnaWallet');
                }
            });

            console.log('[blockchain-service] initialize() success');
            return true;
        } catch (error) {
            console.error('[blockchain-service] Blockchain initialization error:', error);
            return false;
        }
    }

    async addSeed(url, title, tag = '', ipfsHash = '', isPrivate = false) {
        if (!this.initialized) await this.initialize();
        
        try {
            const accounts = await this.web3.eth.getAccounts();
            await this.contract.methods.addSeed(url, title, tag, ipfsHash, isPrivate)
                .send({ from: accounts[0] });
            return true;
        } catch (error) {
            console.error('Error adding seed:', error);
            return false;
        }
    }

    async getSeeds(page = 0, pageSize = 10) {
        if (!this.initialized) await this.initialize();

        try {
            const accounts = await this.web3.eth.getAccounts();
            const start = page * pageSize;
            const end = start + pageSize;
            const seeds = await this.contract.methods.getSeeds(accounts[0], start, end).call();
            return seeds.filter(seed => seed.exists);
        } catch (error) {
            console.error('Error getting seeds:', error);
            return [];
        }
    }

    async deleteSeed(seedId) {
        if (!this.initialized) await this.initialize();

        try {
            const accounts = await this.web3.eth.getAccounts();
            await this.contract.methods.deleteSeed(seedId)
                .send({ from: accounts[0] });
            return true;
        } catch (error) {
            console.error('Error deleting seed:', error);
            return false;
        }
    }

    async isConnected() {
        if (!this.initialized) return false;
        try {
            const accounts = await this.web3.eth.getAccounts();
            return accounts.length > 0;
        } catch {
            return false;
        }
    }

    // Get wallet address
    async getWalletAddress() {
        if (!this.initialized) await this.initialize();
        const accounts = await this.web3.eth.getAccounts();
        return accounts[0];
    }

    // Get a single seed by ID
    async getSeed(seedId) {
        if (!this.initialized) await this.initialize();
        try {
            const accounts = await this.web3.eth.getAccounts();
            const seed = await this.contract.methods.getSeed(accounts[0], seedId).call();
            return seed.exists ? seed : null;
        } catch (error) {
            console.error('Error getting seed:', error);
            return null;
        }
    }

    // Get only my seeds with pagination
    async getMySeeds(page = 0, pageSize = 10) {
        if (!this.initialized) await this.initialize();
        try {
            const accounts = await this.web3.eth.getAccounts();
            const start = page * pageSize;
            const end = Math.min(start + pageSize, this.MAX_PAGE_SIZE);
            const seeds = await this.contract.methods.getMySeeds(start, end).call({ from: accounts[0] });
            return seeds.filter(seed => seed.exists);
        } catch (error) {
            console.error('Error getting my seeds:', error);
            return [];
        }
    }

    // Update an existing seed
    async updateSeed(seedId, newUrl, newTitle, newTag = '', newIpfsHash = '') {
        if (!this.initialized) await this.initialize();
        try {
            const accounts = await this.web3.eth.getAccounts();
            await this.contract.methods.updateSeed(seedId, newUrl, newTitle, newTag, newIpfsHash)
                .send({ from: accounts[0] });
            return true;
        } catch (error) {
            console.error('Error updating seed:', error);
            return false;
        }
    }

    // Toggle seed privacy
    async setSeedPrivacy(seedId, isPrivate) {
        if (!this.initialized) await this.initialize();
        try {
            const accounts = await this.web3.eth.getAccounts();
            await this.contract.methods.setSeedPrivacy(seedId, isPrivate)
                .send({ from: accounts[0] });
            return true;
        } catch (error) {
            console.error('Error toggling seed privacy:', error);
            return false;
        }
    }

    // Check if a seed exists
    async seedExists(seedId) {
        if (!this.initialized) await this.initialize();
        try {
            const accounts = await this.web3.eth.getAccounts();
            return await this.contract.methods.seedExists(accounts[0], seedId).call();
        } catch (error) {
            console.error('Error checking seed existence:', error);
            return false;
        }
    }

    // Get user's total seed count
    async getUserSeedCount() {
        if (!this.initialized) await this.initialize();
        try {
            const accounts = await this.web3.eth.getAccounts();
            return await this.contract.methods.userSeedCount(accounts[0]).call();
        } catch (error) {
            console.error('Error getting seed count:', error);
            return 0;
        }
    }

    // Subscribe to seed events
    subscribeToEvents(callbacks = {}) {
        if (!this.initialized) return;

        // Subscribe to SeedAdded events
        if (callbacks.onSeedAdded) {
            this.contract.events.SeedAdded()
                .on('data', callbacks.onSeedAdded)
                .on('error', console.error);
        }

        // Subscribe to SeedDeleted events
        if (callbacks.onSeedDeleted) {
            this.contract.events.SeedDeleted()
                .on('data', callbacks.onSeedDeleted)
                .on('error', console.error);
        }

        // Subscribe to SeedUpdated events
        if (callbacks.onSeedUpdated) {
            this.contract.events.SeedUpdated()
                .on('data', callbacks.onSeedUpdated)
                .on('error', console.error);
        }

        // Subscribe to SeedPrivacyToggled events
        if (callbacks.onPrivacyToggled) {
            this.contract.events.SeedPrivacyToggled()
                .on('data', callbacks.onPrivacyToggled)
                .on('error', console.error);
        }
    }

    // Upload content to IPFS and return hash
    async uploadToIPFS(content) {
        // Note: You'll need to set up IPFS integration or use a service like Pinata
        // This is a placeholder for IPFS integration
        throw new Error('IPFS upload not implemented');
    }

    // Validate URL length
    validateUrl(url) {
        return url.length > 0 && url.length <= 512 && 
               (url.startsWith('http://') || url.startsWith('https://'));
    }

    // Validate title length
    validateTitle(title) {
        return title.length > 0 && title.length <= 128;
    }

    // Validate tag length
    validateTag(tag) {
        return tag.length <= 32;
    }

    // Validate IPFS hash
    validateIpfsHash(hash) {
        if (!hash) return true;
        return hash.length <= 128 && (hash.startsWith('Qm') || hash.startsWith('bafy'));
    }
}

window.BlockchainService = BlockchainService;
