import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.visualdsa.app',
  appName: 'Visual DSA',
  webDir: 'dist',
  backgroundColor: '#0A0C0D',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#0A0C0D',
    },
    Keyboard: {
      resizeOnFullScreen: true,
    },
  },
};

export default config;
