import type { CapacitorConfig } from "@capacitor/cli";

// Release builds load the live site. For local testing set SUTRA_APP_URL,
// e.g. http://10.0.2.2:3000 (emulator) or http://192.168.1.10:3000 (phone on the same Wi-Fi).
const serverUrl = process.env.SUTRA_APP_URL || "https://sutra-matchmaking-platform.vercel.app";
const isHttpDev = serverUrl.startsWith("http://");

const config: CapacitorConfig = {
  appId: "app.sutra.matchmaking",
  appName: "Sutra",
  webDir: "www",
  server: {
    url: serverUrl,
    cleartext: isHttpDev,
    androidScheme: "https",
    // Only our own site runs inside the app; any other link opens in the browser.
    allowNavigation: [new URL(serverUrl).hostname],
  },
  android: {
    backgroundColor: "#3d0f2f",
    allowMixedContent: isHttpDev,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: "#3d0f2f",
      showSpinner: true,
      spinnerColor: "#f2a31b",
    },
    StatusBar: {
      style: "LIGHT",
      backgroundColor: "#3d0f2f",
    },
  },
};

export default config;
