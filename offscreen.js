// Offscreen audio player for FocusShield.
// Plays sounds/alarm.wav in a loop via HTMLAudioElement.

function getAudioElement() {
  return document.getElementById('alarm-audio');
}

async function startAlarm() {
  const audio = getAudioElement();
  if (!audio) {
    throw new Error('Alarm audio element not found');
  }

  audio.volume = 0.85;
  audio.loop = true;

  if (!audio.paused) {
    return true;
  }

  audio.currentTime = 0;
  await audio.play();
  return !audio.paused;
}

function stopAlarm() {
  const audio = getAudioElement();
  if (!audio) return;
  audio.pause();
  audio.currentTime = 0;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.target !== 'offscreen') return false;

  if (message.type === 'START_ALARM') {
    startAlarm()
      .then((playing) => sendResponse({ ok: playing }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === 'STOP_ALARM') {
    stopAlarm();
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
