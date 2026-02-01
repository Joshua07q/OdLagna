# 🔑 Gemini API Key Setup Guide

## Issue
You added your API key but it's still using the old exhausted key. This happens because the service worker caches the key on startup.

## Quick Fix (2 steps)

### Step 1: Clear Old Data
1. Open Chrome DevTools (F12)
2. Go to **Application** tab
3. Click **Storage** → **Clear site data**
4. Check all boxes
5. Click **Clear site data**

### Step 2: Reload Extension
1. Go to `chrome://extensions`
2. Find "Od Lagna"
3. Click the **Reload** button (circular arrow icon)

### Step 3: Add Your API Key Again
1. Click extension icon
2. Go to Settings
3. Paste your Gemini API key
4. Click Save
5. **Reload the extension again** (important!)

## Verify It's Working

1. Open extension popup
2. Try the chat feature
3. You should see responses without 429 errors

## Alternative: Check Current Key

To see what key is currently being used:

1. Open extension popup
2. Press F12 to open DevTools
3. Go to Console tab
4. Type: `chrome.storage.local.get(['geminiApiKey'], console.log)`
5. Press Enter
6. Check if it shows your new key

## If Still Not Working

The service worker might be using a cached instance. Force restart:

1. Go to `chrome://extensions`
2. Click "service worker" link under Od Lagna
3. Close that console window
4. Click "service worker" again (this restarts it)
5. Try the AI features again

## Get a New API Key

If you need a fresh API key:
1. Go to https://makersuite.google.com/app/apikey
2. Click "Create API Key"
3. Copy the key
4. Follow steps above to add it

## Expected Behavior

After proper setup, you should see:
- ✅ No 429 errors
- ✅ Chat responses work
- ✅ Summarization works
- ✅ AI features respond normally

## Common Issues

### "Still seeing 429 errors"
- Make sure you reloaded the extension AFTER saving the key
- Clear browser cache and storage
- Restart Chrome completely

### "Key not saving"
- Check browser console for errors
- Make sure you have storage permissions
- Try incognito mode to test

### "API key invalid"
- Verify the key is correct (no extra spaces)
- Check the key is enabled in Google Cloud Console
- Make sure Generative Language API is enabled

---

**Quick Summary**: Save key → Reload extension → Test AI features
