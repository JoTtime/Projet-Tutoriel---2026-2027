import { Component } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-enrollments',
    imports: [PageHeaderComponent, TranslatePipe],
    templateUrl: './enrollments.component.html',
    styleUrl: './enrollments.component.scss'
})
export class EnrollmentsComponent {}
