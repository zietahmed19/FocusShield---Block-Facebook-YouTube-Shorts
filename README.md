# FocusShield — Brave Distraction Blocker

A lightweight, 100% local Manifest V3 browser extension for **Brave** (and other Chromium browsers) that blocks **Facebook**, **Instagram**, **TikTok**, and **YouTube Shorts** while keeping normal YouTube videos working.

## Features

- **Facebook Blocking:** Intercepts and redirects `facebook.com`, `www.facebook.com`, `m.facebook.com`, `web.facebook.com`, `fb.com`, and `fb.watch` to a calm focus page (`blocked.html`).
- **Instagram Blocking:** Intercepts and redirects `instagram.com` (including `www.instagram.com`) and `instagr.am`.
- **TikTok Blocking:** Intercepts and redirects `tiktok.com` (including `www.tiktok.com` and `m.tiktok.com`).
- **Optional Messenger Blocking:** Toggle `messenger.com` independently from the popup.
- **YouTube Shorts Blocking (Network + SPA + UI):**
  - Blocks direct navigation to `youtube.com/shorts/*` and `m.youtube.com/shorts/*`.
  - Intercepts YouTube's single-page-app (SPA) navigation (`yt-navigate-start`, `yt-navigate-finish`, `popstate`, link clicks, and DOM mutations) so Shorts never play.
  - Hides Shorts links in the sidebar, Shorts shelves on Home/Subscriptions/Search, individual Shorts cards, and the Shorts tab on channels.
- **Annoying Deterrent Alarm:** Plays a dissonant Web Audio API buzzer in the background via a Manifest V3 offscreen document whenever a blocked site is opened (plays for at least 5 seconds and continues until you leave or close the blocked tab; can be toggled in the popup).
- **Strict Mode (Anti-Impulse Friction):** When enabled, turning off any blocker, the alarm sound, or Strict Mode requires waiting out a 30-second countdown and typing `"I choose to break my focus"`.
- **Local Daily Stats:** Tracks distractions blocked today in `chrome.storage.local` with zero external requests or tracking.

## How to Install in Brave

1. Open Brave and navigate to `brave://extensions`.
2. Turn **ON** the **Developer mode** toggle in the top-right corner.
3. Click **Load unpacked**.
4. Select this project folder (`c:\Users\gntitsetif\Desktop\blockSM`).
5. Click the Extensions puzzle icon in Brave's toolbar and pin **FocusShield** for quick access.

## How to Verify

1. **Facebook block:** Open `https://www.facebook.com` or `https://fb.com` -> you should immediately be redirected to FocusShield's focus page and see today's counter increment.
2. **YouTube Shorts block (direct URL):** Open `https://www.youtube.com/shorts/` -> you should be redirected to the focus page.
3. **YouTube Shorts UI & normal videos:** Open `https://www.youtube.com` -> the "Shorts" sidebar link and Shorts shelves should be hidden, while normal long-form videos continue to play normally.
4. **Strict Mode:** Click the FocusShield icon, enable **Strict Mode**, then try turning off **Block Facebook** -> the 30-second cooldown + typing challenge modal should appear.
