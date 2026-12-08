// Background service worker for FocusShield
// Manages declarativeNetRequest rules, tab enforcement, and local daily block stats.

const RULE_IDS = {
  FACEBOOK: 1,
  MESSENGER: 2,
  SHORTS: 3,
  INSTAGRAM: 4,
  TIKTOK: 5
};

const DEFAULT_SETTINGS = {
  blockFacebook: true,
  blockInstagram: true,
  blockTikTok: true,
  blockMessenger: false,
  blockYouTubeShorts: true,
  enableAlarmSound: true,
  strictMode: false
};

const DOMAIN_BLOCKERS = [
  {
    settingKey: 'blockFacebook',
    siteKey: 'facebook',
    ruleId: RULE_IDS.FACEBOOK,
    domains: ['facebook.com', 'fb.com', 'fb.watch']
  },
  {
    settingKey: 'blockInstagram',
    siteKey: 'instagram',
    ruleId: RULE_IDS.INSTAGRAM,
    domains: ['instagram.com', 'instagr.am']
  },
  {
    settingKey: 'blockTikTok',
    siteKey: 'tiktok',
    ruleId: RULE_IDS.TIKTOK,
    domains: ['tiktok.com']
  },
  {
    settingKey: 'blockMessenger',
    siteKey: 'messenger',
    ruleId: RULE_IDS.MESSENGER,
    domains: ['messenger.com']
  }
];

const STAT_KEYS = ['facebook', 'instagram', 'tiktok', 'shorts', 'messenger'];

// Serialize rule updates to prevent race conditions on rapid toggles.
let syncQueue = Promise.resolve();
let creatingOffscreen = null;
let alarmPenaltyUntil = 0;
let alarmStopTimer = null;

const ALARM_PENALTY_MS = 5000;

async function hasOffscreenDocument() {
  if (!chrome.offscreen) return false;
  if (chrome.runtime.getContexts) {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [chrome.runtime.getURL('offscreen.html')]
    });
    return contexts.length > 0;
  }
  return false;
}

async function ensureOffscreenDocument() {
  if (!chrome.offscreen) return false;
  if (await hasOffscreenDocument()) return true;

  if (creatingOffscreen) {
    await creatingOffscreen;
    return true;
  }

  creatingOffscreen = chrome.offscreen
    .createDocument({
      url: 'offscreen.html',
      reasons: ['AUDIO_PLAYBACK'],
      justification: 'Play an annoying deterrent sound when a blocked social media site is opened.'
    })
    .catch((err) => {
      // Ignore error if another call created it concurrently when getContexts is unavailable.
      if (!String(err && err.message).includes('single offscreen')) {
        throw err;
      }
    })
    .finally(() => {
      creatingOffscreen = null;
    });

  await creatingOffscreen;
  return true;
}

async function stopOffscreenAlarm() {
  if (alarmStopTimer) {
    clearTimeout(alarmStopTimer);
    alarmStopTimer = null;
  }
  alarmPenaltyUntil = 0;

  try {
    await chrome.runtime.sendMessage({ target: 'offscreen', type: 'STOP_ALARM' });
  } catch {
    // Offscreen document may not be open.
  }

  if (chrome.offscreen) {
    try {
      await chrome.offscreen.closeDocument();
    } catch {
      // Ignore if already closed.
    }
  }
}

async function checkAndStopAlarmIfClear() {
  const settings = await getSettings();
  if (!settings.enableAlarmSound) {
    await stopOffscreenAlarm();
    return;
  }

  if (Date.now() < alarmPenaltyUntil) {
    return;
  }

  const blockedUrlPrefix = chrome.runtime.getURL('blocked.html');
  const tabs = await chrome.tabs.query({});
  const hasBlockedTab = tabs.some(
    (tab) => tab.url && tab.url.startsWith(blockedUrlPrefix)
  );

  if (!hasBlockedTab) {
    await stopOffscreenAlarm();
  }
}

async function sendOffscreenAlarmCommand(type) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await chrome.runtime.sendMessage({ target: 'offscreen', type });
      return Boolean(response && response.ok);
    } catch (err) {
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      } else {
        throw err;
      }
    }
  }
  return false;
}

async function triggerAlarm() {
  try {
    const settings = await getSettings();
    if (!settings.enableAlarmSound) return false;

    const ready = await ensureOffscreenDocument();
    if (!ready) return false;

    alarmPenaltyUntil = Date.now() + ALARM_PENALTY_MS;
    const playing = await sendOffscreenAlarmCommand('START_ALARM');

    if (alarmStopTimer) clearTimeout(alarmStopTimer);
    alarmStopTimer = setTimeout(() => {
      checkAndStopAlarmIfClear().catch(() => {});
    }, ALARM_PENALTY_MS + 150);

    return playing;
  } catch (err) {
    console.error('[FocusShield] Failed to trigger alarm:', err);
    return false;
  }
}

/**
 * Return local calendar date as YYYY-MM-DD so daily counters reset at local midnight.
 */
function getLocalDateKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createEmptyStats(dateKey) {
  return {
    date: dateKey,
    facebook: 0,
    instagram: 0,
    tiktok: 0,
    messenger: 0,
    shorts: 0,
    total: 0
  };
}

async function getSettings() {
  return chrome.storage.local.get(DEFAULT_SETTINGS);
}

/**
 * Build dynamic declarativeNetRequest rules from the active settings.
 */
function buildRules(settings) {
  const rules = [];

  for (const blocker of DOMAIN_BLOCKERS) {
    if (!settings[blocker.settingKey]) continue;
    rules.push({
      id: blocker.ruleId,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: { extensionPath: `/blocked.html?site=${blocker.siteKey}` }
      },
      condition: {
        requestDomains: blocker.domains,
        resourceTypes: ['main_frame']
      }
    });
  }

  if (settings.blockYouTubeShorts) {
    rules.push({
      id: RULE_IDS.SHORTS,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: { extensionPath: '/blocked.html?site=shorts' }
      },
      condition: {
        regexFilter: '^https?://([^/]+\\.)?youtube\\.com/shorts(/|\\?|$)',
        resourceTypes: ['main_frame']
      }
    });
  }

  return rules;
}

/**
 * Determine if a URL should be blocked under the current settings, returning the site key or null.
 */
function getBlockedSiteForUrl(rawUrl, settings) {
  if (!rawUrl) return null;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();

  for (const blocker of DOMAIN_BLOCKERS) {
    if (!settings[blocker.settingKey]) continue;
    if (blocker.domains.some((domain) => host === domain || host.endsWith(`.${domain}`))) {
      return blocker.siteKey;
    }
  }

  if (
    settings.blockYouTubeShorts &&
    (host === 'youtube.com' || host.endsWith('.youtube.com')) &&
    /^\/shorts(\/|$)/.test(parsed.pathname)
  ) {
    return 'shorts';
  }

  return null;
}

/**
 * Redirect any currently open tabs that match enabled block rules.
 */
async function enforceOpenTabs(settings) {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (!tab.id || !tab.url) continue;
    const site = getBlockedSiteForUrl(tab.url, settings);
    if (site) {
      const targetUrl = chrome.runtime.getURL(`blocked.html?site=${site}`);
      chrome.tabs.update(tab.id, { url: targetUrl }).catch(() => {});
    }
  }
}

/**
 * Synchronize dynamic declarativeNetRequest rules and open tabs with current settings.
 */
function syncRules() {
  syncQueue = syncQueue
    .then(async () => {
      const settings = await getSettings();
      const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
      const removeRuleIds = existingRules.map((rule) => rule.id);
      const addRules = buildRules(settings);

      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds,
        addRules
      });

      await enforceOpenTabs(settings);
    })
    .catch((err) => {
      console.error('[FocusShield] Failed to sync rules:', err);
    });

  return syncQueue;
}

/**
 * Increment today's block count for a given site key.
 */
async function incrementDailyStat(site) {
  const today = getLocalDateKey();
  const { stats } = await chrome.storage.local.get({ stats: null });
  const current = stats && stats.date === today ? stats : createEmptyStats(today);

  if (STAT_KEYS.includes(site)) {
    current[site] = (current[site] || 0) + 1;
  }
  current.total = (current.total || 0) + 1;

  await chrome.storage.local.set({ stats: current });
  return current;
}

async function getDailyStats() {
  const today = getLocalDateKey();
  const { stats } = await chrome.storage.local.get({ stats: null });
  if (!stats || stats.date !== today) {
    const fresh = createEmptyStats(today);
    await chrome.storage.local.set({ stats: fresh });
    return fresh;
  }
  return stats;
}

chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  const toSet = {};
  for (const [key, defaultValue] of Object.entries(DEFAULT_SETTINGS)) {
    if (stored[key] === undefined) {
      toSet[key] = defaultValue;
    }
  }
  if (Object.keys(toSet).length > 0) {
    await chrome.storage.local.set(toSet);
  }
  await syncRules();
});

chrome.runtime.onStartup.addListener(() => {
  syncRules();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  const ruleKeysChanged =
    changes.blockYouTubeShorts ||
    DOMAIN_BLOCKERS.some((blocker) => Boolean(changes[blocker.settingKey]));

  if (ruleKeysChanged) {
    syncRules();
  }

  if (changes.enableAlarmSound && changes.enableAlarmSound.newValue === false) {
    stopOffscreenAlarm();
  }
});

// Fallback check for SPA or prerendered tab URL changes.
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (!changeInfo.url) return;
  const settings = await getSettings();
  const site = getBlockedSiteForUrl(changeInfo.url, settings);
  if (site) {
    const targetUrl = chrome.runtime.getURL(`blocked.html?site=${site}`);
    chrome.tabs.update(tabId, { url: targetUrl }).catch(() => {});
    return;
  }

  checkAndStopAlarmIfClear().catch(() => {});
});

chrome.tabs.onRemoved.addListener(() => {
  checkAndStopAlarmIfClear().catch(() => {});
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === 'INCREMENT_STAT') {
    incrementDailyStat(message.site)
      .then(async (stats) => {
        const alarmPlaying = await triggerAlarm();
        sendResponse({ ok: true, stats, alarmPlaying });
      })
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === 'GET_STATS') {
    getDailyStats()
      .then(async (stats) => {
        const alarmPlaying = message.ensureAlarm ? await triggerAlarm() : false;
        sendResponse({ ok: true, stats, alarmPlaying });
      })
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  return false;
});
