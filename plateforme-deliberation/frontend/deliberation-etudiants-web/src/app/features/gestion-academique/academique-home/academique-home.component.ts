import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-academique-home',
    imports: [PageHeaderComponent, RouterLink, TranslatePipe],
    templateUrl: './academique-home.component.html',
    styleUrl: './academique-home.component.scss'
})
export class AcademiqueHomeComponent {}
