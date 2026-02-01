Od Lagna — Extension folder

This folder contains the browser extension. To load it as an unpacked extension in Chrome/Edge/Brave:

1. Copy the web3 browser bundle into this folder (required for full on-chain features):

   From your Hardhat project (if you installed `web3` there):

   Windows (cmd.exe):
   copy "..\\1\\node_modules\\web3\\dist\\web3.min.js" "web3.min.js"

   Or manually copy the file `node_modules/web3/dist/web3.min.js` from your project into this folder.

2. Open chrome://extensions, enable Developer mode, click "Load unpacked" and select this `extension/` folder.

Notes:
- The manifest in this folder does not include an inline reference to web3; if `web3.min.js` is present it will be available to the content scripts.
- If you want the build step automated, run a small script from your project root to copy the bundle into this folder after `npm install`.
