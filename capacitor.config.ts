import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.govbr.app',
  appName: 'GOVBR',
  webDir: 'dist',
  // O APK roda o app empacotado (pasta dist). Para testar com hot-reload
  // apontando para um site online, descomente o bloco abaixo:
  // server: { url: 'https://identidade-doc.com', cleartext: true },

  android: {
    backgroundColor: '#FFFFFF',
    allowMixedContent: true,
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
