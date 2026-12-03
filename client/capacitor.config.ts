import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.iplauction.simulator',
  appName: 'IPL Auction Simulator',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#061128',
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
};

export default config;
