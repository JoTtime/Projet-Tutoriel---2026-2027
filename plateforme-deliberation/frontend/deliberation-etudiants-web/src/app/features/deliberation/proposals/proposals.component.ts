import { Component } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-proposals',
    imports: [PageHeaderComponent, TranslatePipe],
    templateUrl: './proposals.component.html',
    styleUrl: './proposals.component.scss'
})
export class ProposalsComponent {}
