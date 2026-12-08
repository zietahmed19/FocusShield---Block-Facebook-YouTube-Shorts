const SITE_COPY = {
  facebook: {
    badge: 'Facebook Blocked',
    headline: 'Stay focused — Facebook is blocked',
    message:
      'Endless feeds are designed to steal your time. Step back and invest this moment in something that matters to you.'
  },
  instagram: {
    badge: 'Instagram Blocked',
    headline: 'Stay focused — Instagram is blocked',
    message:
      'Reels and feeds are built to pull you into autopilot. Protect your focus and stay present.'
  },
  tiktok: {
    badge: 'TikTok Blocked',
    headline: 'Stay focused — TikTok is blocked',
    message:
      'Algorithmic loops are designed to keep you scrolling indefinitely. Reclaim your time right now.'
  },
  messenger: {
    badge: 'Messenger Blocked',
    headline: 'Stay focused — Messenger is blocked',
    message:
      'Messages can wait while you focus. You can adjust Messenger blocking anytime in FocusShield.'
  },
  shorts: {
    badge: 'YouTube Shorts Blocked',
    headline: 'Stay focused — YouTube Shorts is blocked',
    message:
      'Short-form loops drain hours in minutes. Long-form videos on YouTube are still available whenever you need them.'
  },
  default: {
    badge: 'Distraction Blocked',
    headline: 'Stay focused — distraction blocked',
    message: 'Take a deep breath. Your attention is worth protecting.'
  }
};

function renderStats(stats) {
  if (!stats) return;
  document.getElementById('total-count').textContent = String(stats.total || 0);
  document.getElementById('fb-count').textContent = String(stats.facebook || 0);
  document.getElementById('ig-count').textContent = String(stats.instagram || 0);
  document.getElementById('tiktok-count').textContent = String(stats.tiktok || 0);
  document.getElementById('shorts-count').textContent = String(stats.shorts || 0);
  document.getElementById('messenger-count').textContent = String(stats.messenger || 0);
}

function closeCurrentTab() {
  if (chrome.tabs && chrome.tabs.getCurrent) {
    chrome.tabs.getCurrent((tab) => {
      if (tab && tab.id) {
        chrome.tabs.remove(tab.id);
      } else {
        window.close();
      }
    });
  } else {
    window.close();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const site = params.get('site') || 'default';
  const copy = SITE_COPY[site] || SITE_COPY.default;

  document.getElementById('site-badge').textContent = copy.badge;
  document.getElementById('headline').textContent = copy.headline;
  document.getElementById('submessage').textContent = copy.message;

  let alarmEnabled = true;
  let fallbackAudio = null;

  function stopFallbackAlarm() {
    if (!fallbackAudio) return;
    fallbackAudio.pause();
    fallbackAudio.currentTime = 0;
  }

  function startFallbackAlarm() {
    if (!alarmEnabled) return;
    if (!fallbackAudio) {
      fallbackAudio = new Audio(chrome.runtime.getURL('sounds/alarm.wav'));
      fallbackAudio.loop = true;
      fallbackAudio.volume = 0.85;
    }

    fallbackAudio.play().catch(() => {
      const notice = document.getElementById('alarm-notice');
      notice.textContent = 'Browser paused autoplay — click anywhere on this page to play alarm.';
      notice.classList.remove('hidden');

      const unlock = () => {
        document.removeEventListener('pointerdown', unlock, true);
        document.removeEventListener('keydown', unlock, true);
        if (alarmEnabled && fallbackAudio) {
          fallbackAudio.play().catch(() => {});
          notice.textContent =
            'Deterrent alarm active — close this tab or return to focus to silence it (5s min).';
        }
      };
      document.addEventListener('pointerdown', unlock, true);
      document.addEventListener('keydown', unlock, true);
    });
  }

  chrome.storage.local.get({ enableAlarmSound: true }, (settings) => {
    alarmEnabled = Boolean(settings.enableAlarmSound);
    if (alarmEnabled) {
      document.getElementById('alarm-notice').classList.remove('hidden');
    }
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes.enableAlarmSound) return;
    alarmEnabled = Boolean(changes.enableAlarmSound.newValue);
    if (!alarmEnabled) {
      stopFallbackAlarm();
      document.getElementById('alarm-notice').classList.add('hidden');
    }
  });

  // Only increment the daily counter on fresh blocks, not manual page reloads.
  const navEntries = performance.getEntriesByType('navigation');
  const isReload = navEntries.length > 0 && navEntries[0].type === 'reload';
  const messageType = isReload ? 'GET_STATS' : 'INCREMENT_STAT';

  chrome.runtime.sendMessage({ type: messageType, site, ensureAlarm: true }, (response) => {
    if (chrome.runtime.lastError || !response || !response.ok) {
      if (alarmEnabled) startFallbackAlarm();
      return;
    }
    renderStats(response.stats);
    if (alarmEnabled && !response.alarmPlaying) {
      startFallbackAlarm();
    }
  });

  document.getElementById('go-back-btn').addEventListener('click', () => {
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    if (site === 'shorts') {
      window.location.href = 'https://www.youtube.com/';
      return;
    }
    closeCurrentTab();
  });

  document.getElementById('close-tab-btn').addEventListener('click', closeCurrentTab);
});
