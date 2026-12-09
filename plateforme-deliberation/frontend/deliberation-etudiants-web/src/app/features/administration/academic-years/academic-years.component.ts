import { Component } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-academic-years',
    imports: [PageHeaderComponent, TranslatePipe],
    templateUrl: './academic-years.component.html',
    styleUrl: './academic-years.component.scss'
})
export class AcademicYearsComponent {}
