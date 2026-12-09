/** DecisionState codes of the analysis document. The codes stay in French. */
export type DecisionState =
  | 'ADMIS'
  | 'ADMIS_APRES_RATTRAPAGE'
  | 'SOUS_CONDITION'
  | 'A_DELIBERER'
  | 'AJOURNE'
  | 'BLOQUE_POUR_DETTE';

export interface DecisionStateInfo {
  code: DecisionState;
  /** Official label of Table 9 (French in every language). */
  label: string;
  /** Colour of design document Table 9 (CSS variable of the shared tokens). */
  color: string;
}

export const DECISION_STATES: Record<DecisionState, DecisionStateInfo> = {
  ADMIS: { code: 'ADMIS', label: 'ADMIS', color: 'var(--state-admis)' },
  ADMIS_APRES_RATTRAPAGE: {
    code: 'ADMIS_APRES_RATTRAPAGE',
    label: 'ADMIS APRES RATTRAPAGE',
    color: 'var(--state-admis-apres-rattrapage)'
  },
  SOUS_CONDITION: { code: 'SOUS_CONDITION', label: 'SOUS CONDITION', color: 'var(--state-sous-condition)' },
  A_DELIBERER: { code: 'A_DELIBERER', label: 'A DELIBERER', color: 'var(--state-a-deliberer)' },
  AJOURNE: { code: 'AJOURNE', label: 'AJOURNE', color: 'var(--state-ajourne)' },
  BLOQUE_POUR_DETTE: {
    code: 'BLOQUE_POUR_DETTE',
    label: 'BLOQUE POUR DETTE',
    color: 'var(--state-bloque-pour-dette)'
  }
};

/** UE outcome codes (ValidationMode). */
export type ValidationMode = 'CA' | 'CPC' | 'NC';
