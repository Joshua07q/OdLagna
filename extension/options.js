// Od Lagna settings & onboarding management with Blockchain wallet

let blockchainService;

document.addEventListener('DOMContentLoaded', async () => {
  // Initialize blockchain service
  blockchainService = new BlockchainService();
  
  // Restore preferences and API key
  chrome.storage.local.get([
    'odlagnaSettings',
    'odlagnaBlockchain',
    'odlagnaWallet',
    'geminiApiKey',
    'privateSeeds'
  ], async (result) => {
    const settings = result.odlagnaSettings || {};
    
    // Set feature toggles - wait for DOM elements to be ready
    const browserTranslateEl = document.getElementById('enable-browser-translate');
    const suggestionsEl = document.getElementById('enable-suggestions');
    const analysisEl = document.getElementById('enable-analysis');
    
    if (browserTranslateEl) browserTranslateEl.checked = settings.browserTranslate !== false;
    if (suggestionsEl) suggestionsEl.checked = settings.suggestions !== false;
    if (analysisEl) analysisEl.checked = settings.analysis !== false;

    // Set Gemini API key if exists
    if (result.geminiApiKey) {
      document.getElementById('gemini-api-key').value = result.geminiApiKey;
    }

    // Set blockchain preferences
    document.getElementById('blockchain-sync').checked = result.odlagnaBlockchain || false;
    document.getElementById('private-seeds').checked = result.privateSeeds || false;

    // Initialize blockchain if wallet was connected
    if (result.odlagnaWallet) {
      await initializeBlockchain();
    }
    const opts = result.odlagnaSettings || {};
    document.getElementById('summarizer-toggle').checked = opts.summarizer !== false;
    document.getElementById('translator-toggle').checked = opts.translator !== false;
    document.getElementById('rewriter-toggle').checked = opts.rewriter !== false;
    document.getElementById('proofreader-toggle').checked = opts.proofreader !== false;
    document.getElementById('prompt-toggle').checked = opts.prompt !== false;
    document.getElementById('writer-toggle').checked = opts.writer !== false;
    document.getElementById('preferred-lang').value = opts.preferredLang || '';
    document.getElementById('blockchain-toggle').checked = !!result.odlagnaBlockchain;
    updateWalletUI(result.odlagnaWallet || '');
  });

  document.getElementById('toggles-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const opts = {
      summarizer: document.getElementById('summarizer-toggle').checked,
      translator: document.getElementById('translator-toggle').checked,
      rewriter: document.getElementById('rewriter-toggle').checked,
      proofreader: document.getElementById('proofreader-toggle').checked,
      prompt: document.getElementById('prompt-toggle').checked,
      writer: document.getElementById('writer-toggle').checked,
      preferredLang: document.getElementById('preferred-lang').value.trim()
    };
    chrome.storage.local.set({ odlagnaSettings: opts }, () => {
      alert('Preferences saved!');
    });
  });

  // Blockchain initialization
  async function initializeBlockchain() {
    try {
      const initialized = await blockchainService.initialize();
      if (initialized) {
        const walletAddress = await blockchainService.getWalletAddress();
        document.getElementById('wallet-status').textContent = `Connected: ${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}`;
        document.getElementById('contract-status').textContent = 'Connected to OdLagnaSeedStorage contract';
        
        // Get seed count
        const seeds = await blockchainService.getSeeds(0, 1);
        document.getElementById('seed-count').textContent = seeds.length.toString();
      }
    } catch (error) {
      console.error('Blockchain initialization error:', error);
      if (error.message.includes('MetaMask not installed')) {
        document.getElementById('wallet-status').innerHTML = 'MetaMask not installed. <a href="https://metamask.io" target="_blank" style="color: var(--text-accent)">Install MetaMask</a>';
        document.getElementById('connect-wallet').disabled = true;
      } else {
        document.getElementById('wallet-status').textContent = 'Connection failed: ' + error.message;
      }
    }
  }

  // Connect wallet button
  document.getElementById('connect-wallet').addEventListener('click', async () => {
    try {
      await initializeBlockchain();
    } catch (error) {
      alert('Failed to connect wallet: ' + error.message);
    }
  });

  // Blockchain sync toggle
  document.getElementById('blockchain-sync').addEventListener('change', (e) => {
    chrome.storage.local.set({ odlagnaBlockchain: e.target.checked });
  });

  // Private seeds toggle
  document.getElementById('private-seeds').addEventListener('change', (e) => {
    chrome.storage.local.set({ privateSeeds: e.target.checked });
  });

  document.getElementById('reset-onboarding').addEventListener('click', () => {
    chrome.storage.local.remove('odlagnaOnboarding', () => {
      alert('Onboarding reset. You will see the tour on popup reload.');
    });
  });

  // Save preferences when toggles change
  ['enable-browser-translate', 'enable-suggestions', 'enable-analysis'].forEach(id => {
    document.getElementById(id).addEventListener('change', function() {
      const settings = {
        browserTranslate: document.getElementById('enable-browser-translate').checked,
        suggestions: document.getElementById('enable-suggestions').checked,
        analysis: document.getElementById('enable-analysis').checked
      };
      
      chrome.storage.local.set({ odlagnaSettings: settings }, () => {
        const status = document.createElement('div');
        status.textContent = 'Settings saved!';
        status.style.color = '#4CAF50';
        status.style.marginTop = '10px';
        this.parentNode.appendChild(status);
        setTimeout(() => status.remove(), 2000);
      });
    });
  });

  function updateWalletUI(addr) {
    const el = document.getElementById('wallet-status');
    if (!addr) {
      el.textContent = 'Not connected';
    } else {
      el.textContent = 'Connected: ' + addr.slice(0, 6) + '...' + addr.slice(-4);
    }
  }
});
