import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RattrapageHomeComponent } from './rattrapage-home.component';

describe('RattrapageHomeComponent', () => {
  let component: RattrapageHomeComponent;
  let fixture: ComponentFixture<RattrapageHomeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RattrapageHomeComponent],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(RattrapageHomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
