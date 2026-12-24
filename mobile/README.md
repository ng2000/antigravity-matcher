# Sutra on phones

Both options show the live website, so a web release updates them at once. There is no separate mobile backend.

## Install from the browser (nothing to build)

- **Android (Chrome):** open the site and tap **Install**, or menu, *Add to Home screen*.
- **iPhone (Safari):** open the site, tap **Share**, then *Add to Home Screen*. Notifications on iPhone work only after this.

## Android app (Capacitor)

This folder wraps the live site in a native Android app. It opens the production address unless `SUTRA_APP_URL` is set. The app ID is `app.sutra.matchmaking`.

You need Android Studio and JDK 17 (the project's Gradle 8.2 does not run on JDK 21, so pick 17 as the Gradle JDK).

```bash
cd mobile
npm install
npx cap sync android
npx cap open android      # then Build, Build APK(s) or App Bundle(s)
```

To load a site on your own computer instead, set the address before `cap sync`: `http://10.0.2.2:3000` for the emulator, or `http://<your PC's address>:3000` for a phone on the same Wi-Fi. Run `cap sync` again without it before a release build.

- A Play Store release also needs a signing key and a developer account. Neither has been set up. Keep the signing key out of git.
- Links to other sites open in the browser (`allowNavigation` in `capacitor.config.ts`).
- Web notifications have not been tested inside this wrapper.

## iOS app

Not created yet. On a Mac with Xcode: `npm install @capacitor/ios@6`, `npx cap add ios`, `npx cap open ios`.
