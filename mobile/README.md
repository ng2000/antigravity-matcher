# Sutra Mobile App Wrapper (Android & iOS)

This folder wraps the responsive **Sutra** web application (`D:\Project 1 antigravity`) into an installable native mobile app using **Capacitor**.

## Option 1 — Instant Install (No SDK Needed)
The main web app is already configured as a **Progressive Web App (PWA)**:
- On **Android (Chrome)**: Open the deployed HTTPS Sutra URL and tap **Install** on the banner (or menu → *Add to Home Screen*).
- On **iPhone (Safari)**: Open the URL, tap **Share**, then **Add to Home Screen**.

## Option 2 — Build a Native Android APK / Play Store AAB
> Compiling an `.apk` or `.aab` requires **Java JDK 17+** and **Android Studio / Android SDK** (not currently installed on this PC).

Once Android Studio is installed:
1. Deploy your Sutra Next.js app to an HTTPS host (or note your PC's LAN IP for local testing).
2. In `mobile/`, run:
   ```powershell
   npm install
   $env:SUTRA_APP_URL="https://your-deployed-sutra-url.com"
   npx cap sync android
   npx cap open android
   ```
   *(For the Android Emulator pointing at your PC's `localhost:3000`, the default `http://10.0.2.2:3000` already works.)*
3. In Android Studio, click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

## Option 3 — iOS App (macOS + Xcode required)
```bash
npm install
SUTRA_APP_URL="https://your-deployed-sutra-url.com" npx cap add ios
npx cap open ios
```
