import { Component } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-import-notes',
    imports: [PageHeaderComponent, TranslatePipe],
    templateUrl: './import-notes.component.html',
    styleUrl: './import-notes.component.scss'
})
export class ImportNotesComponent {}
