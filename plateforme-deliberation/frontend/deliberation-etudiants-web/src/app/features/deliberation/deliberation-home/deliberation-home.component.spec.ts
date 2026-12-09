import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DeliberationHomeComponent } from './deliberation-home.component';

describe('DeliberationHomeComponent', () => {
  let component: DeliberationHomeComponent;
  let fixture: ComponentFixture<DeliberationHomeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DeliberationHomeComponent],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(DeliberationHomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
