import { JurySession, parametersEditable } from './session.model';

describe('parametersEditable (D11)', () => {
  const session = (status: JurySession['status'], decisionsRecorded = 0): JurySession => ({
    id: 1,
    tag: 'N1',
    title: 'Engineering, Level 1',
    academicYear: '2025/2026',
    status,
    undecidedFiles: 0,
    decisionsRecorded
  });

  it('opens the parameters only before or after the jury session', () => {
    expect(parametersEditable(session('PRE_DELIBEREE', 0))).toBeTrue();
    expect(parametersEditable(session('PRE_DELIBEREE', 1))).toBeFalse();
    expect(parametersEditable(session('EN_RATTRAPAGE', 5))).toBeTrue();
    expect(parametersEditable(session('ROUVERTE', 5))).toBeTrue();
    expect(parametersEditable(session('OUVERTE'))).toBeFalse();
    expect(parametersEditable(session('CLOTUREE'))).toBeFalse();
    expect(parametersEditable(session('ARCHIVEE'))).toBeFalse();
  });
});
