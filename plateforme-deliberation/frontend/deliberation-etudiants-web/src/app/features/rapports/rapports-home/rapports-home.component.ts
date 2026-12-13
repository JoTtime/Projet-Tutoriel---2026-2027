import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { MOCK_DOCUMENTS } from '../../../core/mocks/mock-workspace.data';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

/** Decision lists and deliberation reports (PV) of each cohort, with their status (F13, F14). */
@Component({
  selector: 'app-rapports-home',
  imports: [PageHeaderComponent, RouterLink, IconComponent, TranslatePipe],
  templateUrl: './rapports-home.component.html',
  styleUrl: './rapports-home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RapportsHomeComponent {
  readonly i18n = inject(I18nService);
  /** The Academic Officer produces the documents; the other roles read them. */
  readonly readOnly = !inject(AuthService).hasAnyRole(['GESTIONNAIRE']);
  /** The documents of the school of the account; the single Administrator serves both schools and sees them all. */
  readonly rows = inject(AuthService).hasAnyRole(['ADMIN'])
    ? MOCK_DOCUMENTS
    : MOCK_DOCUMENTS.filter((row) => row.school === inject(ThemeService).schoolTag());
  readonly toast = signal('');
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  download(): void {
    this.toast.set(this.i18n.t('reports.mock'));
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.toast.set(''), 3000);
  }
}
