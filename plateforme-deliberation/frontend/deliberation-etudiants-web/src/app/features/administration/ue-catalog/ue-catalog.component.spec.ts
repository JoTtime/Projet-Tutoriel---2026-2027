import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UeCatalogComponent } from './ue-catalog.component';

describe('UeCatalogComponent', () => {
  let component: UeCatalogComponent;
  let fixture: ComponentFixture<UeCatalogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UeCatalogComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(UeCatalogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
