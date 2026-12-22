import type { CapacitorConfig } from "@capacitor/cli";

// Point SUTRA_APP_URL to your deployed HTTPS site (e.g., https://sutra.yourdomain.com)
// or to your local LAN IP during dev testing (e.g., http://192.168.1.10:3000).
const serverUrl = process.env.SUTRA_APP_URL || "http://10.0.2.2:3000";
const isHttpDev = serverUrl.startsWith("http://");

const config: CapacitorConfig = {
  appId: "app.sutra.matchmaking",
  appName: "Sutra",
  webDir: "www",
  server: {
    url: serverUrl,
    cleartext: isHttpDev,
    androidScheme: "https",
    allowNavigation: ["*"],
  },
  android: {
    backgroundColor: "#faf7f5",
    allowMixedContent: isHttpDev,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: "#faf7f5",
      showSpinner: true,
      spinnerColor: "#be123c",
    },
    StatusBar: {
      style: "LIGHT",
      backgroundColor: "#be123c",
    },
  },
};

export default config;
