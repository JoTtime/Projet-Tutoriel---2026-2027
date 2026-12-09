import { Component } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-students',
    imports: [PageHeaderComponent, TranslatePipe],
    templateUrl: './students.component.html',
    styleUrl: './students.component.scss'
})
export class StudentsComponent {}
