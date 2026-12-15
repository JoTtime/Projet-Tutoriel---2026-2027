/** Decision codes of the analysis document (they stay in French in the app). */
export type DecisionState = 'ADMIS' | 'ADMIS_APRES_RATTRAPAGE' | 'SOUS_CONDITION' | 'A_DELIBERER' | 'AJOURNE' | 'BLOQUE_POUR_DETTE';

/** Colours of the decision states (design document, Table 9). */
/** Fill of each state tag (solid, white text, like the web tags): dark enough for white text. */
export const STATE_COLORS: Record<DecisionState, string> = {
  ADMIS: '#007a55',
  ADMIS_APRES_RATTRAPAGE: '#1f7f59',
  SOUS_CONDITION: '#a87600',
  A_DELIBERER: '#2848d0',
  AJOURNE: '#d9363e',
  BLOQUE_POUR_DETTE: '#c8161d'
};

/** A student file the jury has to look at (borderline case of the current deliberation). */
export interface JuryFile {
  id: number;
  fullName: string;
  studentId: string;
  annualCredits: number;
  totalCredits: number;
  /** Credits missing to reach the admission threshold. */
  gap: number;
  /** Proposal of the platform. */
  proposal: DecisionState;
  /** Kind of case, used by the filters of the home screen. */
  kind: 'borderline' | 'conditional' | 'debt';
  decided: boolean;
}

/** A decision recorded by the jury, newest first. */
export interface RecentDecision {
  fullName: string;
  studentId: string;
  state: DecisionState;
  at: string;
  by: string;
}
