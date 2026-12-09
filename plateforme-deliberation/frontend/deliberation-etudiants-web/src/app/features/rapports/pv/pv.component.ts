import { Component } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-pv',
    imports: [PageHeaderComponent, TranslatePipe],
    templateUrl: './pv.component.html',
    styleUrl: './pv.component.scss'
})
export class PvComponent {}
