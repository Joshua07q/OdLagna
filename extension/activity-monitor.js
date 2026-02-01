/**
 * Activity Monitor Content Script
 * 
 * Injected into web pages to monitor user activity:
 * - Scroll events and viewport tracking
 * - Click and interaction tracking
 * - Media detection and playback monitoring
 * - Content extraction
 * 
 * Sends activity data to background service worker for processing
 */

(function() {
  'use strict';

  // Prevent multiple injections
  if (window.odlagnaActivityMonitorLoaded) {
    console.log('[ActivityMonitor] Already loaded, skipping');
    return;
  }
  window.odlagnaActivityMonitorLoaded = true;

  console.log('[ActivityMonitor] Initializing activity monitoring...');

  // Activity tracking state
  let activityId = null;
  let lastScrollTime = 0;
  let lastScrollDepth = 0;
  const SCROLL_DEBOUNCE = 200; // ms
  
  // Dwell time tracking
  let currentSection = null;
  let sectionStartTime = null;
  const sectionDwellTimes = new Map(); // section identifier -> total dwell time
  
  // Viewport intersection tracking
  const elementViewTimes = new Map(); // element -> { startTime, totalTime }
  let intersectionObserver = null;

  /**
   * Initialize activity tracking
   */
  function initializeTracking() {
    // Notify background to start tracking
    chrome.runtime.sendMessage({
      type: 'START_ACTIVITY_TRACKING',
      url: window.location.href,
      title: document.title
    }, (response) => {
      if (response && response.success) {
        activityId = response.activityId;
        console.log('[ActivityMonitor] Activity tracking started:', activityId);
        
        // Set up event listeners
        setupScrollTracking();
        setupViewportTracking();
        setupInteractionTracking();
        setupMediaTracking();
        extractInitialContent();
      }
    });
  }

  /**
   * Set up scroll tracking with debouncing
   * Requirement 1.4: Track scroll depth and visible content
   */
  function setupScrollTracking() {
    let scrollTimeout = null;

    window.addEventListener('scroll', () => {
      const now = Date.now();
      
      // Debounce scroll events
      if (now - lastScrollTime < SCROLL_DEBOUNCE) {
        if (scrollTimeout) {
          clearTimeout(scrollTimeout);
        }
      }

      scrollTimeout = setTimeout(() => {
        const scrollDepth = calculateScrollDepth();
        const visibleContent = getVisibleContent();
        const sectionId = getSectionIdentifier();

        // Calculate dwell time for previous section
        if (currentSection && currentSection !== sectionId && sectionStartTime) {
          const dwellTime = now - sectionStartTime;
          const existingDwell = sectionDwellTimes.get(currentSection) || 0;
          sectionDwellTimes.set(currentSection, existingDwell + dwellTime);
        }

        // Update current section
        if (sectionId !== currentSection) {
          currentSection = sectionId;
          sectionStartTime = now;
        }

        // Only send if scroll depth changed significantly
        if (Math.abs(scrollDepth - lastScrollDepth) > 5) {
          sendScrollEvent(scrollDepth, visibleContent, sectionId);
          lastScrollDepth = scrollDepth;
          lastScrollTime = now;
        }
      }, SCROLL_DEBOUNCE);
    }, { passive: true });

    console.log('[ActivityMonitor] Scroll tracking enabled');
  }

  /**
   * Set up viewport intersection observer
   * Requirement 5.3, 5.2: Detect elements in viewport and track viewing duration
   */
  function setupViewportTracking() {
    // Create intersection observer
    intersectionObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        const element = entry.target;
        const elementId = getElementId(element);

        if (entry.isIntersecting) {
          // Element entered viewport
          if (!elementViewTimes.has(elementId)) {
            elementViewTimes.set(elementId, {
              element: element,
              startTime: Date.now(),
              totalTime: 0,
              type: element.tagName.toLowerCase()
            });
          } else {
            // Element re-entered viewport
            const viewData = elementViewTimes.get(elementId);
            viewData.startTime = Date.now();
          }
        } else {
          // Element left viewport
          const viewData = elementViewTimes.get(elementId);
          if (viewData && viewData.startTime) {
            const dwellTime = Date.now() - viewData.startTime;
            viewData.totalTime += dwellTime;
            viewData.startTime = null;

            // Send viewport event for significant dwell times (>1 second)
            if (viewData.totalTime > 1000) {
              sendViewportEvent(elementId, viewData);
            }
          }
        }
      });
    }, {
      threshold: [0, 0.25, 0.5, 0.75, 1.0], // Track at multiple visibility levels
      rootMargin: '0px'
    });

    // Observe important elements
    const elementsToObserve = document.querySelectorAll(
      'img, video, h1, h2, h3, article, section, [data-track-view]'
    );

    elementsToObserve.forEach(el => {
      intersectionObserver.observe(el);
    });

    // Watch for dynamically added elements
    const mutationObserver = new MutationObserver((mutations) => {
      mutations.forEach(mutation => {
        mutation.addedNodes.forEach(node => {
          if (node.nodeType === 1) { // Element node
            const tagName = node.tagName.toLowerCase();
            if (['img', 'video', 'h1', 'h2', 'h3', 'article', 'section'].includes(tagName)) {
              intersectionObserver.observe(node);
            }
          }
        });
      });
    });

    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true
    });

    console.log('[ActivityMonitor] Viewport tracking enabled');
  }

  /**
   * Get unique identifier for an element
   */
  function getElementId(element) {
    // Try to use ID
    if (element.id) {
      return `#${element.id}`;
    }

    // Try to use data attributes
    if (element.dataset.trackId) {
      return element.dataset.trackId;
    }

    // Generate based on tag, class, and position
    const tagName = element.tagName.toLowerCase();
    const className = element.className ? `.${element.className.split(' ')[0]}` : '';
    const index = Array.from(element.parentNode?.children || []).indexOf(element);
    
    return `${tagName}${className}[${index}]`;
  }

  /**
   * Send viewport event to background
   * Requirement 5.2: Identify focus areas based on dwell time
   */
  function sendViewportEvent(elementId, viewData) {
    if (!activityId) return;

    chrome.runtime.sendMessage({
      type: 'RECORD_VIEWPORT_VIEW',
      activityId,
      elementId,
      elementType: viewData.type,
      totalViewTime: viewData.totalTime,
      timestamp: Date.now()
    }).catch(err => {
      console.error('[ActivityMonitor] Failed to send viewport event:', err);
    });
  }

  /**
   * Get focus areas based on dwell time threshold
   * Requirement 5.2: Identify focus areas based on dwell time
   */
  function getFocusAreas(threshold = 5000) {
    const focusAreas = [];

    elementViewTimes.forEach((viewData, elementId) => {
      if (viewData.totalTime >= threshold) {
        focusAreas.push({
          elementId,
          elementType: viewData.type,
          dwellTime: viewData.totalTime,
          element: viewData.element
        });
      }
    });

    // Sort by dwell time descending
    focusAreas.sort((a, b) => b.dwellTime - a.dwellTime);

    return focusAreas;
  }

  /**
   * Calculate scroll depth percentage
   */
  function calculateScrollDepth() {
    const windowHeight = window.innerHeight;
    const documentHeight = document.documentElement.scrollHeight;
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop;

    if (documentHeight <= windowHeight) {
      return 100;
    }

    const scrollPercentage = (scrollTop / (documentHeight - windowHeight)) * 100;
    return Math.min(Math.round(scrollPercentage), 100);
  }

  /**
   * Get visible content in viewport
   */
  function getVisibleContent() {
    const viewportHeight = window.innerHeight;
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    const viewportBottom = scrollTop + viewportHeight;

    // Find elements in viewport
    const elements = document.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li');
    let visibleText = '';

    elements.forEach(el => {
      const rect = el.getBoundingClientRect();
      const elementTop = rect.top + scrollTop;
      const elementBottom = elementTop + rect.height;

      // Check if element is in viewport
      if (elementTop < viewportBottom && elementBottom > scrollTop) {
        const text = el.textContent.trim();
        if (text.length > 0) {
          visibleText += text + ' ';
        }
      }
    });

    // Limit to 500 characters
    return visibleText.substring(0, 500).trim();
  }

  /**
   * Get section identifier based on scroll position
   * Requirement 1.4: Track which sections were viewed
   */
  function getSectionIdentifier() {
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    const viewportHeight = window.innerHeight;
    const viewportMiddle = scrollTop + (viewportHeight / 2);

    // Find the heading closest to viewport middle
    const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
    let closestHeading = null;
    let closestDistance = Infinity;

    headings.forEach(heading => {
      const rect = heading.getBoundingClientRect();
      const headingTop = rect.top + scrollTop;
      const distance = Math.abs(headingTop - viewportMiddle);

      if (distance < closestDistance) {
        closestDistance = distance;
        closestHeading = heading;
      }
    });

    if (closestHeading) {
      return closestHeading.textContent.trim().substring(0, 50);
    }

    // Fallback to scroll depth range
    const scrollDepth = calculateScrollDepth();
    return `section_${Math.floor(scrollDepth / 10) * 10}`;
  }

  /**
   * Calculate dwell time for a section
   * Requirement 5.1: Calculate dwell time per section
   */
  function calculateDwellTime(sectionId) {
    return sectionDwellTimes.get(sectionId) || 0;
  }

  /**
   * Get all section dwell times
   */
  function getAllDwellTimes() {
    const dwellData = {};
    sectionDwellTimes.forEach((time, section) => {
      dwellData[section] = time;
    });
    return dwellData;
  }

  /**
   * Send scroll event to background
   */
  function sendScrollEvent(scrollDepth, visibleContent, sectionId) {
    if (!activityId) return;

    const dwellTime = calculateDwellTime(sectionId);

    chrome.runtime.sendMessage({
      type: 'RECORD_SCROLL',
      activityId,
      scrollDepth,
      visibleContent,
      sectionId,
      dwellTime,
      timestamp: Date.now()
    }).catch(err => {
      console.error('[ActivityMonitor] Failed to send scroll event:', err);
    });
  }

  /**
   * Set up interaction tracking
   * Requirement 5.4: Track clicks, focus, and input events
   */
  function setupInteractionTracking() {
    // Track clicks on links, buttons, and interactive elements
    // Requirement 5.4: Track clicks on links, buttons, and interactive elements
    document.addEventListener('click', (e) => {
      const target = getElementDescriptor(e.target);
      const context = getInteractionContext(e.target);
      
      sendInteractionEvent('click', target, {
        x: e.clientX,
        y: e.clientY,
        context,
        isLink: e.target.tagName === 'A',
        isButton: e.target.tagName === 'BUTTON' || e.target.type === 'button',
        href: e.target.href || null,
        text: e.target.textContent?.trim().substring(0, 100) || null
      });
    }, { passive: true });

    // Track focus events on form inputs
    // Requirement 5.4: Record focus events on form inputs
    document.addEventListener('focusin', (e) => {
      const target = getElementDescriptor(e.target);
      const context = getInteractionContext(e.target);
      
      sendInteractionEvent('focus', target, {
        tagName: e.target.tagName,
        type: e.target.type || null,
        name: e.target.name || null,
        placeholder: e.target.placeholder || null,
        context,
        isFormElement: ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)
      });
    }, { passive: true });

    // Track input events (debounced)
    let inputTimeout = null;
    document.addEventListener('input', (e) => {
      if (inputTimeout) {
        clearTimeout(inputTimeout);
      }

      inputTimeout = setTimeout(() => {
        const target = getElementDescriptor(e.target);
        const context = getInteractionContext(e.target);
        
        sendInteractionEvent('input', target, {
          tagName: e.target.tagName,
          type: e.target.type || null,
          name: e.target.name || null,
          context,
          valueLength: e.target.value?.length || 0
        });
      }, 1000);
    }, { passive: true });

    // Track form submissions
    document.addEventListener('submit', (e) => {
      const form = e.target;
      const target = getElementDescriptor(form);
      const context = getInteractionContext(form);
      
      sendInteractionEvent('submit', target, {
        action: form.action || null,
        method: form.method || 'get',
        fieldCount: form.elements.length,
        context
      });
    }, { passive: true });

    // Track selection/copy events
    document.addEventListener('copy', (e) => {
      const selection = window.getSelection();
      const selectedText = selection.toString().trim();
      
      if (selectedText.length > 0) {
        sendInteractionEvent('copy', 'text-selection', {
          textLength: selectedText.length,
          text: selectedText.substring(0, 200) // First 200 chars
        });
      }
    }, { passive: true });

    console.log('[ActivityMonitor] Interaction tracking enabled');
  }

  /**
   * Get element descriptor for tracking
   */
  function getElementDescriptor(element) {
    if (!element) return 'unknown';

    const tagName = element.tagName.toLowerCase();
    const id = element.id ? `#${element.id}` : '';
    const className = element.className ? `.${element.className.split(' ')[0]}` : '';
    
    return `${tagName}${id}${className}`;
  }

  /**
   * Get interaction context
   * Requirement 5.4: Capture interaction targets and context
   */
  function getInteractionContext(element) {
    const context = {
      tagName: element.tagName,
      role: element.getAttribute('role'),
      ariaLabel: element.getAttribute('aria-label'),
      title: element.title
    };

    // Get parent context
    const parent = element.parentElement;
    if (parent) {
      context.parentTag = parent.tagName;
      context.parentId = parent.id || null;
      context.parentClass = parent.className?.split(' ')[0] || null;
    }

    // Get nearest heading for context
    const nearestHeading = findNearestHeading(element);
    if (nearestHeading) {
      context.nearestHeading = nearestHeading.textContent.trim().substring(0, 100);
    }

    // Get section context
    const section = element.closest('section, article, main');
    if (section) {
      context.section = getElementDescriptor(section);
    }

    return context;
  }

  /**
   * Find nearest heading above an element
   */
  function findNearestHeading(element) {
    let current = element;
    
    // Search upward in DOM
    while (current && current !== document.body) {
      // Check previous siblings
      let sibling = current.previousElementSibling;
      while (sibling) {
        if (/^H[1-6]$/.test(sibling.tagName)) {
          return sibling;
        }
        // Check children of sibling
        const heading = sibling.querySelector('h1, h2, h3, h4, h5, h6');
        if (heading) return heading;
        
        sibling = sibling.previousElementSibling;
      }
      
      current = current.parentElement;
    }
    
    return null;
  }

  /**
   * Send interaction event to background
   */
  function sendInteractionEvent(type, target, data) {
    if (!activityId) return;

    chrome.runtime.sendMessage({
      type: 'RECORD_INTERACTION',
      activityId,
      interactionType: type,
      target,
      data
    }).catch(err => {
      console.error('[ActivityMonitor] Failed to send interaction event:', err);
    });
  }

  /**
   * Set up media tracking
   * Requirement 1.1: Capture media consumption
   */
  function setupMediaTracking() {
    // Track video elements
    const videos = document.querySelectorAll('video');
    videos.forEach(video => {
      trackMediaElement(video, 'video');
    });

    // Track audio elements
    const audios = document.querySelectorAll('audio');
    audios.forEach(audio => {
      trackMediaElement(audio, 'audio');
    });

    // Track YouTube iframes
    const iframes = document.querySelectorAll('iframe[src*="youtube.com"], iframe[src*="youtu.be"]');
    iframes.forEach(iframe => {
      trackYouTubeVideo(iframe);
    });

    // Detect podcast players
    // Requirement 2.3: Identify podcast players
    detectPodcastPlayers();

    // Detect music services
    // Requirement 2.3: Identify music services
    detectMusicServices();

    // Watch for dynamically added media
    const observer = new MutationObserver((mutations) => {
      mutations.forEach(mutation => {
        mutation.addedNodes.forEach(node => {
          if (node.nodeType === 1) { // Element node
            if (node.tagName === 'VIDEO') {
              trackMediaElement(node, 'video');
            } else if (node.tagName === 'AUDIO') {
              trackMediaElement(node, 'audio');
            } else if (node.tagName === 'IFRAME' && 
                       (node.src.includes('youtube.com') || node.src.includes('youtu.be'))) {
              trackYouTubeVideo(node);
            }
          }
        });
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    console.log('[ActivityMonitor] Media tracking enabled');
  }

  /**
   * Track HTML5 media element (video/audio)
   * Requirement 2.1, 2.2: Track play/pause events and capture metadata
   */
  function trackMediaElement(element, type) {
    let playStartTime = null;
    let totalPlayTime = 0;
    let playCount = 0;
    let pauseCount = 0;
    let seekCount = 0;
    let lastProgress = 0;

    // Play event - Requirement 2.1
    element.addEventListener('play', () => {
      playStartTime = Date.now();
      playCount++;
      console.log('[ActivityMonitor] Media play started:', type);
      
      // Send play event
      sendMediaPlaybackEvent(type, getMediaTitle(element), totalPlayTime, {
        src: element.src || element.currentSrc,
        duration: element.duration * 1000, // Convert to ms
        currentTime: element.currentTime * 1000,
        event: 'play',
        playCount,
        userInitiated: true,
        metadata: extractMediaMetadata(element)
      });
    });

    // Pause event - Requirement 2.1
    element.addEventListener('pause', () => {
      if (playStartTime) {
        const sessionTime = Date.now() - playStartTime;
        totalPlayTime += sessionTime;
        playStartTime = null;
        pauseCount++;
        
        // Send pause event
        sendMediaPlaybackEvent(type, getMediaTitle(element), totalPlayTime, {
          src: element.src || element.currentSrc,
          duration: element.duration * 1000,
          currentTime: element.currentTime * 1000,
          event: 'pause',
          pauseCount,
          sessionTime,
          metadata: extractMediaMetadata(element)
        });
      }
    });

    // Ended event
    element.addEventListener('ended', () => {
      if (playStartTime) {
        totalPlayTime += Date.now() - playStartTime;
        playStartTime = null;
      }

      // Send ended event with full playback data
      // Requirement 2.2: Record playback duration and progress
      sendMediaPlaybackEvent(type, getMediaTitle(element), totalPlayTime, {
        src: element.src || element.currentSrc,
        duration: element.duration * 1000,
        currentTime: element.currentTime * 1000,
        event: 'ended',
        playCount,
        pauseCount,
        seekCount,
        completed: true,
        metadata: extractMediaMetadata(element)
      });
    });

    // Track seeking
    element.addEventListener('seeked', () => {
      seekCount++;
    });

    // Track progress periodically
    element.addEventListener('timeupdate', () => {
      const progress = (element.currentTime / element.duration) * 100;
      
      // Report progress at 25%, 50%, 75%, 100%
      if (progress >= 25 && lastProgress < 25) {
        reportProgress(element, type, 25, totalPlayTime);
        lastProgress = 25;
      } else if (progress >= 50 && lastProgress < 50) {
        reportProgress(element, type, 50, totalPlayTime);
        lastProgress = 50;
      } else if (progress >= 75 && lastProgress < 75) {
        reportProgress(element, type, 75, totalPlayTime);
        lastProgress = 75;
      }
    });
  }

  /**
   * Extract media metadata
   * Requirement 2.2: Capture media metadata (title, artist, duration)
   */
  function extractMediaMetadata(element) {
    const metadata = {
      duration: element.duration,
      currentTime: element.currentTime,
      volume: element.volume,
      muted: element.muted,
      playbackRate: element.playbackRate
    };

    // Try to extract additional metadata from attributes
    if (element.dataset.title) metadata.title = element.dataset.title;
    if (element.dataset.artist) metadata.artist = element.dataset.artist;
    if (element.dataset.album) metadata.album = element.dataset.album;
    
    // Try to get metadata from video/audio track info
    if (element.videoTracks && element.videoTracks.length > 0) {
      metadata.videoTrack = {
        label: element.videoTracks[0].label,
        language: element.videoTracks[0].language
      };
    }
    
    if (element.audioTracks && element.audioTracks.length > 0) {
      metadata.audioTrack = {
        label: element.audioTracks[0].label,
        language: element.audioTracks[0].language
      };
    }

    return metadata;
  }

  /**
   * Report playback progress
   */
  function reportProgress(element, type, progress, totalPlayTime) {
    sendMediaPlaybackEvent(type, getMediaTitle(element), totalPlayTime, {
      src: element.src || element.currentSrc,
      duration: element.duration * 1000,
      currentTime: element.currentTime * 1000,
      event: 'progress',
      progress,
      metadata: extractMediaMetadata(element)
    });
  }

  /**
   * Get media title from element
   */
  function getMediaTitle(element) {
    // Try various attributes
    return element.title || 
           element.getAttribute('aria-label') || 
           element.getAttribute('alt') ||
           element.src?.split('/').pop() || 
           'Untitled Media';
  }

  /**
   * Track YouTube video
   * Requirement 2.3: Detect YouTube videos via iframe and player API
   */
  function trackYouTubeVideo(iframe) {
    // Extract video ID from URL
    const src = iframe.src;
    const videoIdMatch = src.match(/(?:embed\/|v=)([a-zA-Z0-9_-]+)/);
    
    if (videoIdMatch) {
      const videoId = videoIdMatch[1];
      console.log('[ActivityMonitor] YouTube video detected:', videoId);
      
      // Try to get video title from page context
      let videoTitle = `YouTube Video (${videoId})`;
      
      // Check for title in nearby elements
      const container = iframe.closest('div, article, section');
      if (container) {
        const titleElement = container.querySelector('h1, h2, h3, [class*="title"]');
        if (titleElement) {
          videoTitle = titleElement.textContent.trim() || videoTitle;
        }
      }
      
      // Record YouTube video presence
      sendMediaPlaybackEvent('video', videoTitle, 0, {
        platform: 'youtube',
        videoId,
        src,
        detected: true,
        userInitiated: false // Will be updated if play event detected
      });
      
      // Try to set up YouTube IFrame API if available
      if (window.YT && window.YT.Player) {
        try {
          const player = new YT.Player(iframe, {
            events: {
              'onStateChange': (event) => {
                handleYouTubeStateChange(event, videoId, videoTitle);
              }
            }
          });
        } catch (err) {
          console.log('[ActivityMonitor] YouTube API not available:', err.message);
        }
      }
    }
  }

  /**
   * Handle YouTube player state changes
   */
  function handleYouTubeStateChange(event, videoId, videoTitle) {
    // YT.PlayerState: UNSTARTED (-1), ENDED (0), PLAYING (1), PAUSED (2), BUFFERING (3), CUED (5)
    if (event.data === 1) { // PLAYING
      console.log('[ActivityMonitor] YouTube video playing:', videoId);
      sendMediaPlaybackEvent('video', videoTitle, 0, {
        platform: 'youtube',
        videoId,
        userInitiated: true,
        state: 'playing'
      });
    } else if (event.data === 0) { // ENDED
      console.log('[ActivityMonitor] YouTube video ended:', videoId);
      const duration = event.target.getDuration ? event.target.getDuration() * 1000 : 0;
      sendMediaPlaybackEvent('video', videoTitle, duration, {
        platform: 'youtube',
        videoId,
        userInitiated: true,
        state: 'ended'
      });
    }
  }

  /**
   * Detect podcast players
   * Requirement 2.3: Identify podcast players
   */
  function detectPodcastPlayers() {
    // Common podcast player selectors
    const podcastSelectors = [
      '[class*="podcast"]',
      '[class*="audio-player"]',
      '[data-podcast]',
      'iframe[src*="spotify.com/embed"]',
      'iframe[src*="soundcloud.com"]',
      'iframe[src*="anchor.fm"]',
      'iframe[src*="podcasts.apple.com"]'
    ];

    podcastSelectors.forEach(selector => {
      const elements = document.querySelectorAll(selector);
      elements.forEach(el => {
        const title = el.getAttribute('data-title') || 
                     el.getAttribute('title') || 
                     'Podcast Episode';
        
        sendMediaPlaybackEvent('podcast', title, 0, {
          platform: detectPlatform(el),
          detected: true,
          selector: selector
        });
      });
    });
  }

  /**
   * Detect music services
   * Requirement 2.3: Identify music services
   */
  function detectMusicServices() {
    // Common music service selectors
    const musicSelectors = [
      'iframe[src*="spotify.com/embed"]',
      'iframe[src*="soundcloud.com"]',
      'iframe[src*="music.apple.com"]',
      'iframe[src*="bandcamp.com"]',
      '[class*="music-player"]'
    ];

    musicSelectors.forEach(selector => {
      const elements = document.querySelectorAll(selector);
      elements.forEach(el => {
        const title = el.getAttribute('data-title') || 
                     el.getAttribute('title') || 
                     'Music Track';
        
        sendMediaPlaybackEvent('audio', title, 0, {
          platform: detectPlatform(el),
          detected: true,
          selector: selector
        });
      });
    });
  }

  /**
   * Detect platform from element
   */
  function detectPlatform(element) {
    const src = element.src || element.getAttribute('data-src') || '';
    
    if (src.includes('youtube.com') || src.includes('youtu.be')) return 'youtube';
    if (src.includes('spotify.com')) return 'spotify';
    if (src.includes('soundcloud.com')) return 'soundcloud';
    if (src.includes('apple.com')) return 'apple';
    if (src.includes('anchor.fm')) return 'anchor';
    if (src.includes('bandcamp.com')) return 'bandcamp';
    
    return 'unknown';
  }

  /**
   * Send media playback event to background
   */
  function sendMediaPlaybackEvent(mediaType, title, duration, metadata) {
    if (!activityId) return;

    chrome.runtime.sendMessage({
      type: 'RECORD_MEDIA_PLAYBACK',
      activityId,
      mediaType,
      title,
      duration,
      metadata
    }).catch(err => {
      console.error('[ActivityMonitor] Failed to send media event:', err);
    });
  }

  /**
   * Extract initial content from page
   */
  function extractInitialContent() {
    const content = {
      title: document.title,
      text: extractPageText(),
      headings: extractHeadings(),
      metadata: extractMetadata()
    };

    chrome.runtime.sendMessage({
      type: 'UPDATE_ACTIVITY_CONTENT',
      activityId,
      content
    }).catch(err => {
      console.error('[ActivityMonitor] Failed to send content:', err);
    });
  }

  /**
   * Extract page text
   */
  function extractPageText() {
    const clone = document.body.cloneNode(true);
    
    // Remove non-content elements
    const elementsToRemove = clone.querySelectorAll('script, style, noscript, iframe, nav, header, footer, aside');
    elementsToRemove.forEach(el => el.remove());

    let text = clone.innerText || clone.textContent || '';
    text = text.replace(/\s+/g, ' ').trim();

    // Limit to 5000 characters
    return text.substring(0, 5000);
  }

  /**
   * Extract headings
   */
  function extractHeadings() {
    const headings = [];
    const headingElements = document.querySelectorAll('h1, h2, h3, h4, h5, h6');

    headingElements.forEach(el => {
      const level = parseInt(el.tagName.substring(1));
      const text = el.textContent.trim();
      
      if (text.length > 0) {
        headings.push({ level, text });
      }
    });

    return headings;
  }

  /**
   * Extract metadata
   */
  function extractMetadata() {
    const metadata = {
      domain: window.location.hostname,
      path: window.location.pathname
    };

    // Extract meta tags
    const metaTags = document.querySelectorAll('meta');
    metaTags.forEach(tag => {
      const name = tag.getAttribute('name') || tag.getAttribute('property');
      const content = tag.getAttribute('content');
      
      if (name && content) {
        metadata[name] = content;
      }
    });

    return metadata;
  }

  /**
   * Finalize activity when page unloads
   */
  window.addEventListener('beforeunload', () => {
    if (activityId) {
      chrome.runtime.sendMessage({
        type: 'FINALIZE_ACTIVITY',
        activityId
      }).catch(() => {
        // Page is unloading, ignore errors
      });
    }
  });

  // Start tracking when page is loaded
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeTracking);
  } else {
    initializeTracking();
  }

  console.log('[ActivityMonitor] Activity monitor loaded successfully');
})();
