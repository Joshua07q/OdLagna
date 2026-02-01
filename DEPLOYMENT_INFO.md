# Deployment Information

## Hardhat Local Network

**Network URL:** http://127.0.0.1:8545/
**Chain ID:** 31337

## Deployed Contract

**Contract Name:** OdLagnaSeedStorageFinal
**Contract Address:** `0x5FbDB2315678afecb367f032d93F642f64180aa3`

## Test Accounts

**Account #0 (Default):**
- Address: `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`
- Private Key: `0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80`
- Balance: 10000 ETH

## Extension Configuration

The contract address has been updated in:
- `extension/injected.js`
- `extension/content.js`

## Next Steps

1. Load the extension in your browser (Chrome/Edge/Brave)
2. Go to `chrome://extensions/`
3. Enable "Developer mode"
4. Click "Load unpacked" and select the `extension` folder
5. Connect MetaMask to localhost:8545
6. Import the test account using the private key above
7. Test the blockchain features in the extension

## Notes

- The Hardhat node is running in the background (Process ID: 2)
- All data will be reset when the node is restarted
- Use the test accounts for development only
