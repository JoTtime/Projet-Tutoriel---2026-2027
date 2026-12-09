import { Component } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-programs',
    imports: [PageHeaderComponent, TranslatePipe],
    templateUrl: './programs.component.html',
    styleUrl: './programs.component.scss'
})
export class ProgramsComponent {}
