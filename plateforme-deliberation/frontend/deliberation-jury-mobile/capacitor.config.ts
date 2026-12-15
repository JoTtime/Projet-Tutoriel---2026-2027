import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor configuration of the Delibero app for the jury (Android only for now).
 * The application id cannot change once the app is published on Google Play (decision D16).
 */
/**
 * Demo APK on the local network (scripts/build-demo-apk.ps1 sets DELIBERO_LAN=1 before `cap sync`): the app calls the
 * backend of the PC over plain HTTP, so its own pages are served from http://localhost as well (no mixed content).
 * Never for a release: the published app talks to the HTTPS backend only.
 */
const lan = process.env['DELIBERO_LAN'] === '1';

const config: CapacitorConfig = {
  appId: 'cm.saintjean.delibero',
  appName: 'Delibero',
  webDir: 'www',
  ...(lan ? { server: { androidScheme: 'http', cleartext: true } } : {}),
  android: {
    // Only HTTPS in production. Live reload over the LAN uses http (see README).
    allowMixedContent: false
  }
};

export default config;
