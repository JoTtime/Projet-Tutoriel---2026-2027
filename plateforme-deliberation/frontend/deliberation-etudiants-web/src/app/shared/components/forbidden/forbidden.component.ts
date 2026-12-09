import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PageHeaderComponent } from '../page-header/page-header.component';

@Component({
    selector: 'app-forbidden',
    imports: [PageHeaderComponent, RouterLink, TranslatePipe],
    templateUrl: './forbidden.component.html',
    styleUrl: './forbidden.component.scss'
})
export class ForbiddenComponent {}
