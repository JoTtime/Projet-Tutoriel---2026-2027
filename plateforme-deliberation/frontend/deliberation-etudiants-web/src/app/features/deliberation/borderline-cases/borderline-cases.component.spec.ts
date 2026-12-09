import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BorderlineCasesComponent } from './borderline-cases.component';

describe('BorderlineCasesComponent', () => {
  let component: BorderlineCasesComponent;
  let fixture: ComponentFixture<BorderlineCasesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BorderlineCasesComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(BorderlineCasesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
