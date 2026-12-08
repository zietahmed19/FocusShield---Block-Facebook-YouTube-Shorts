// Content script for YouTube:
// 1. Intercepts SPA navigation to /shorts/* and redirects to blocked.html?site=shorts.
// 2. Toggles the CSS class that hides Shorts shelves, tabs, and sidebar links.

(() => {
  const HIDE_CLASS = 'focusshield-hide-shorts';
  let shortsBlocked = true;
  let lastCheckedUrl = '';
  let observer = null;

  function isShortsPath(pathname) {
    return /^\/shorts(\/|$)/.test(pathname || '');
  }

  function redirectToBlocked() {
    const blockedUrl = chrome.runtime.getURL('blocked.html?site=shorts');
    window.location.replace(blockedUrl);
  }

  function checkCurrentUrl() {
    if (!shortsBlocked) return;
    if (isShortsPath(window.location.pathname)) {
      redirectToBlocked();
    }
  }

  function applyShortsHidingClass() {
    const root = document.documentElement;
    if (!root) return;
    if (shortsBlocked) {
      root.classList.add(HIDE_CLASS);
    } else {
      root.classList.remove(HIDE_CLASS);
    }
  }

  /**
   * Fallback DOM cleanup for elements whose structure varies across YouTube experiments.
   */
  function hideDynamicShortsElements() {
    if (!shortsBlocked || !document.body) return;

    const tabs = document.querySelectorAll('yt-tab-shape, tp-yt-paper-tab');
    for (const tab of tabs) {
      const label = (tab.getAttribute('tab-title') || tab.textContent || '').trim().toLowerCase();
      if (label === 'shorts') {
        tab.style.setProperty('display', 'none', 'important');
      }
    }
  }

  function startObserver() {
    if (observer || !document.documentElement) return;

    observer = new MutationObserver(() => {
      if (window.location.href !== lastCheckedUrl) {
        lastCheckedUrl = window.location.href;
        checkCurrentUrl();
      }
      hideDynamicShortsElements();
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  // Intercept clicks on Shorts links before YouTube's SPA router can open the Shorts player.
  document.addEventListener(
    'click',
    (event) => {
      if (!shortsBlocked) return;
      const anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null;
      if (!anchor) return;

      try {
        const targetUrl = new URL(anchor.href, window.location.origin);
        if (
          (targetUrl.hostname === 'youtube.com' || targetUrl.hostname.endsWith('.youtube.com')) &&
          isShortsPath(targetUrl.pathname)
        ) {
          event.preventDefault();
          event.stopPropagation();
          redirectToBlocked();
        }
      } catch {
        // Ignore malformed hrefs
      }
    },
    true
  );

  // Listen to YouTube SPA navigation events and browser history navigation.
  window.addEventListener('yt-navigate-start', checkCurrentUrl, true);
  window.addEventListener('yt-navigate-finish', checkCurrentUrl, true);
  window.addEventListener('popstate', checkCurrentUrl, true);
  window.addEventListener('hashchange', checkCurrentUrl, true);

  // Initialize from stored setting immediately at document_start.
  chrome.storage.local.get({ blockYouTubeShorts: true }, (res) => {
    shortsBlocked = Boolean(res.blockYouTubeShorts);
    applyShortsHidingClass();
    checkCurrentUrl();
    startObserver();
    hideDynamicShortsElements();
  });

  // React immediately when the user toggles "Block YouTube Shorts" in the popup.
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes.blockYouTubeShorts) return;
    shortsBlocked = Boolean(changes.blockYouTubeShorts.newValue);
    applyShortsHidingClass();

    if (shortsBlocked) {
      checkCurrentUrl();
      hideDynamicShortsElements();
    } else {
      // Restore any inline-hidden channel tabs when Shorts blocking is turned off.
      document.querySelectorAll('yt-tab-shape, tp-yt-paper-tab').forEach((tab) => {
        if (tab.style.display === 'none') {
          tab.style.removeProperty('display');
        }
      });
    }
  });
})();
