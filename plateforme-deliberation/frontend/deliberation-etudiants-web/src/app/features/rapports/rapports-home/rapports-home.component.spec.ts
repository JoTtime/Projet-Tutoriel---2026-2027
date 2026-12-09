import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RapportsHomeComponent } from './rapports-home.component';

describe('RapportsHomeComponent', () => {
  let component: RapportsHomeComponent;
  let fixture: ComponentFixture<RapportsHomeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RapportsHomeComponent],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(RapportsHomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
