import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-rattrapage-home',
    imports: [PageHeaderComponent, RouterLink, TranslatePipe],
    templateUrl: './rattrapage-home.component.html',
    styleUrl: './rattrapage-home.component.scss'
})
export class RattrapageHomeComponent {}
