import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor configuration of the Delibero app for the jury (Android only for now).
 * The application id cannot change once the app is published on Google Play (decision D16).
 */
const config: CapacitorConfig = {
  appId: 'cm.saintjean.delibero',
  appName: 'Delibero',
  webDir: 'www',
  android: {
    // Only HTTPS in production. Live reload over the LAN uses http (see README).
    allowMixedContent: false
  }
};

export default config;
