import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.visualdsa.app',
  appName: 'Visual DSA',
  webDir: 'dist',
  backgroundColor: '#0A0C0D',
  server: {
    androidScheme: 'https',
  },
};

export default config;
