import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { IdleService } from './core/services/idle.service';
import { SchoolContextService } from './core/services/school-context.service';
import { ThemeService } from './core/services/theme.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  /** Applies the saved theme (light, dark or system) as soon as the app starts. */
  private readonly theme = inject(ThemeService);

  constructor() {
    // Signs the person out after the inactivity delay (PB-07).
    inject(IdleService).start();
    // Loads the signed-in account's schools and applies the active school's colour (PB-64).
    inject(SchoolContextService).load();
  }
}
