import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.govbr.app',
  appName: 'GOVBR',
  webDir: 'dist',
  // O APK roda o app empacotado (dist); .env.apk define a API da VPS.

  android: {
    backgroundColor: '#FFFFFF',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    overScrollMode: 'never',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#1351B4',
    },
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: true,
      backgroundColor: '#FFFFFF',
      showSpinner: false,
      launchFadeOutDuration: 0,
    },
  },
};

export default config;
