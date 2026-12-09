import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-administration-home',
    imports: [PageHeaderComponent, RouterLink, TranslatePipe],
    templateUrl: './administration-home.component.html',
    styleUrl: './administration-home.component.scss'
})
export class AdministrationHomeComponent {}
