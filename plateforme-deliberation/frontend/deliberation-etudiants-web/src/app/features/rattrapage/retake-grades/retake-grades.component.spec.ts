import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RetakeGradesComponent } from './retake-grades.component';

describe('RetakeGradesComponent', () => {
  let component: RetakeGradesComponent;
  let fixture: ComponentFixture<RetakeGradesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RetakeGradesComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(RetakeGradesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
