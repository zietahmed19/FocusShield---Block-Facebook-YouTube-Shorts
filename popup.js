const DEFAULT_SETTINGS = {
  blockFacebook: true,
  blockInstagram: true,
  blockTikTok: true,
  blockMessenger: false,
  blockYouTubeShorts: true,
  enableAlarmSound: true,
  strictMode: false
};

const COOLDOWN_SECONDS = 30;
const CHALLENGE_PHRASE = 'I choose to break my focus';

const SETTING_ELEMENTS = {
  blockFacebook: 'toggle-facebook',
  blockInstagram: 'toggle-instagram',
  blockTikTok: 'toggle-tiktok',
  blockMessenger: 'toggle-messenger',
  blockYouTubeShorts: 'toggle-shorts',
  enableAlarmSound: 'toggle-alarm',
  strictMode: 'toggle-strict'
};

let currentSettings = { ...DEFAULT_SETTINGS };
let pendingDisableKey = null;
let countdownTimer = null;
let secondsRemaining = COOLDOWN_SECONDS;
let testAudio = null;

function updateStatusPill() {
  const pill = document.getElementById('status-pill');
  const anyActive =
    currentSettings.blockFacebook ||
    currentSettings.blockInstagram ||
    currentSettings.blockTikTok ||
    currentSettings.blockMessenger ||
    currentSettings.blockYouTubeShorts;

  if (anyActive) {
    pill.textContent = currentSettings.strictMode ? 'Strict' : 'Active';
    pill.classList.remove('paused');
  } else {
    pill.textContent = 'Paused';
    pill.classList.add('paused');
  }
}

function renderSettings(settings) {
  currentSettings = { ...DEFAULT_SETTINGS, ...settings };
  for (const [key, elementId] of Object.entries(SETTING_ELEMENTS)) {
    const el = document.getElementById(elementId);
    if (el) el.checked = Boolean(currentSettings[key]);
  }
  updateStatusPill();
}

function renderStats(stats) {
  if (!stats) return;
  document.getElementById('stat-total').textContent = String(stats.total || 0);
  document.getElementById('stat-fb').textContent = String(stats.facebook || 0);
  document.getElementById('stat-ig').textContent = String(stats.instagram || 0);
  document.getElementById('stat-tiktok').textContent = String(stats.tiktok || 0);
  document.getElementById('stat-shorts').textContent = String(stats.shorts || 0);
  document.getElementById('stat-messenger').textContent = String(stats.messenger || 0);
}

function updateConfirmButtonState() {
  const input = document.getElementById('challenge-input');
  const confirmBtn = document.getElementById('confirm-disable-btn');
  const phraseMatched = input.value.trim() === CHALLENGE_PHRASE;
  confirmBtn.disabled = !(secondsRemaining <= 0 && phraseMatched);
}

function closeFrictionModal() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  pendingDisableKey = null;
  document.getElementById('friction-modal').classList.add('hidden');
}

function openFrictionModal(settingKey) {
  pendingDisableKey = settingKey;
  secondsRemaining = COOLDOWN_SECONDS;

  const modal = document.getElementById('friction-modal');
  const countdownText = document.getElementById('countdown-text');
  const progressFill = document.getElementById('progress-fill');
  const challengeInput = document.getElementById('challenge-input');

  document.getElementById('challenge-phrase').textContent = CHALLENGE_PHRASE;
  challengeInput.value = '';
  countdownText.textContent = `${secondsRemaining}s`;
  progressFill.style.width = '0%';
  updateConfirmButtonState();

  modal.classList.remove('hidden');

  if (countdownTimer) clearInterval(countdownTimer);
  countdownTimer = setInterval(() => {
    secondsRemaining = Math.max(0, secondsRemaining - 1);
    countdownText.textContent = secondsRemaining > 0 ? `${secondsRemaining}s` : 'Ready';
    const pct = ((COOLDOWN_SECONDS - secondsRemaining) / COOLDOWN_SECONDS) * 100;
    progressFill.style.width = `${pct}%`;
    updateConfirmButtonState();

    if (secondsRemaining <= 0) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }, 1000);
}

async function applySettingChange(key, value) {
  currentSettings[key] = value;
  await chrome.storage.local.set({ [key]: value });
  updateStatusPill();
}

function handleToggle(key, checkbox) {
  const nextValue = checkbox.checked;

  // Require friction only when turning OFF a protection while Strict Mode is active.
  if (currentSettings.strictMode && nextValue === false) {
    checkbox.checked = true;
    openFrictionModal(key);
    return;
  }

  applySettingChange(key, nextValue);
}

document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.local.get(DEFAULT_SETTINGS, (stored) => {
    renderSettings(stored);
  });

  chrome.runtime.sendMessage({ type: 'GET_STATS' }, (response) => {
    if (!chrome.runtime.lastError && response && response.ok) {
      renderStats(response.stats);
    }
  });

  for (const [key, elementId] of Object.entries(SETTING_ELEMENTS)) {
    const el = document.getElementById(elementId);
    el.addEventListener('change', () => handleToggle(key, el));
  }

  document.getElementById('test-sound-btn').addEventListener('click', () => {
    const btn = document.getElementById('test-sound-btn');
    if (testAudio && !testAudio.paused) {
      testAudio.pause();
      testAudio.currentTime = 0;
      btn.textContent = 'Test';
      return;
    }

    if (!testAudio) {
      testAudio = new Audio(chrome.runtime.getURL('sounds/alarm.wav'));
      testAudio.volume = 0.85;
      testAudio.addEventListener('ended', () => {
        btn.textContent = 'Test';
      });
    }

    testAudio.currentTime = 0;
    btn.textContent = 'Stop';
    testAudio.play().catch(() => {
      btn.textContent = 'Test';
    });
  });

  document.getElementById('challenge-input').addEventListener('input', updateConfirmButtonState);

  document.getElementById('cancel-disable-btn').addEventListener('click', closeFrictionModal);

  document.getElementById('confirm-disable-btn').addEventListener('click', async () => {
    if (!pendingDisableKey || secondsRemaining > 0) return;
    const keyToDisable = pendingDisableKey;
    closeFrictionModal();

    const el = document.getElementById(SETTING_ELEMENTS[keyToDisable]);
    if (el) el.checked = false;
    await applySettingChange(keyToDisable, false);
  });
});
