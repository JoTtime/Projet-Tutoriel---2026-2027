import { Component } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-retake-grades',
    imports: [PageHeaderComponent, TranslatePipe],
    templateUrl: './retake-grades.component.html',
    styleUrl: './retake-grades.component.scss'
})
export class RetakeGradesComponent {}
