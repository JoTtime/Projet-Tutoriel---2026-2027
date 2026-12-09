import { Component } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-borderline-cases',
    imports: [PageHeaderComponent, TranslatePipe],
    templateUrl: './borderline-cases.component.html',
    styleUrl: './borderline-cases.component.scss'
})
export class BorderlineCasesComponent {}
