import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AcademiqueHomeComponent } from './academique-home.component';

describe('AcademiqueHomeComponent', () => {
  let component: AcademiqueHomeComponent;
  let fixture: ComponentFixture<AcademiqueHomeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AcademiqueHomeComponent],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(AcademiqueHomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
