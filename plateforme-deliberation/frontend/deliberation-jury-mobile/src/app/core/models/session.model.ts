/** DeliberationStatus codes of the design document (they stay in French). */
export type DeliberationStatus = 'OUVERTE' | 'PRE_DELIBEREE' | 'EN_RATTRAPAGE' | 'CLOTUREE' | 'ROUVERTE' | 'ARCHIVEE';

/** A deliberation session the signed-in jury member sits on. */
export interface JurySession {
  id: number;
  /** Short tag shown in the menu pill, e.g. "N1". */
  tag: string;
  title: string;
  academicYear: string;
  status: DeliberationStatus;
  /** Undecided borderline files (badge of the Files tab). */
  undecidedFiles: number;
  /** Jury decisions already recorded in the current jury session. */
  decisionsRecorded: number;
}

/**
 * Decision D11: the chair may change the validation parameters only before the jury session
 * (PRE_DELIBEREE, no decision recorded yet) or after it (EN_RATTRAPAGE, ROUVERTE). Never in OUVERTE.
 */
export function parametersEditable(s: JurySession): boolean {
  return (s.status === 'PRE_DELIBEREE' && s.decisionsRecorded === 0) || s.status === 'EN_RATTRAPAGE' || s.status === 'ROUVERTE';
}

/** Translation key that explains the lock state of the parameters. */
export function parametersLockKey(s: JurySession): string {
  if (s.status === 'PRE_DELIBEREE') {
    return s.decisionsRecorded === 0 ? 'params.lock.before' : 'params.lock.inSession';
  }
  if (s.status === 'EN_RATTRAPAGE' || s.status === 'ROUVERTE') {
    return 'params.lock.after';
  }
  return 'params.lock.status';
}
