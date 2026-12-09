import { Component } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-ue-catalog',
    imports: [PageHeaderComponent, TranslatePipe],
    templateUrl: './ue-catalog.component.html',
    styleUrl: './ue-catalog.component.scss'
})
export class UeCatalogComponent {}
