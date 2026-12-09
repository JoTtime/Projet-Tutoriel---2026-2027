import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

/** Colour of the Android status bar icons: light on the photo headers, dark on white pages. */
@Injectable({ providedIn: 'root' })
export class StatusBarService {
  set(onDark: boolean): void {
    if (!Capacitor.isNativePlatform()) {
      return;
    }
    // Style.Dark = light icons, for a dark background.
    void StatusBar.setStyle({ style: onDark ? Style.Dark : Style.Light }).catch(() => undefined);
  }
}
