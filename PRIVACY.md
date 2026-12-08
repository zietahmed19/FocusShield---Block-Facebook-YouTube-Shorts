# Privacy Policy for FocusShield

**Last updated:** December 8, 2026

FocusShield ("the Extension") is built to protect your attention without compromising your privacy.

## 1. Data Collection
FocusShield **does not collect, log, sell, share, or transmit any personal information or browsing history** to any external server or third party.

## 2. Local Storage
All extension settings (such as enabled site blockers, Strict Mode preference, alarm sound toggle, and daily block counts) are stored strictly on your local device using the browser's `chrome.storage.local` API. This data never leaves your browser.

## 3. Permissions Usage
- **`declarativeNetRequest` & Host Permissions (`facebook.com`, `fb.com`, `fb.watch`, `messenger.com`, `instagram.com`, `instagr.am`, `tiktok.com`, `youtube.com`):** Used solely inside your browser to redirect blocked pages to the local `blocked.html` focus page and to hide YouTube Shorts UI elements.
- **`storage`:** Used solely to save your preferences and daily block statistics locally.
- **`tabs`:** Used solely to redirect open tabs when a blocker is turned on and to stop the local deterrent alarm once all `blocked.html` tabs are closed.
- **`offscreen`:** Used solely to play the bundled local audio file (`sounds/alarm.wav`) when a block triggers.

## 4. Network Requests & Remote Code
FocusShield makes **zero external network requests**, uses **no analytics or tracking scripts**, and executes **no remote code**.

## 5. Contact
If you have questions about this privacy policy, you can open an issue on the project repository:
https://github.com/zietahmed19/FocusShield---Block-Facebook-YouTube-Shorts/issues
