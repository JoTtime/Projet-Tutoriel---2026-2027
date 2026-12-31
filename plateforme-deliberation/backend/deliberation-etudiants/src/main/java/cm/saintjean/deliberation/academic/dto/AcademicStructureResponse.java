package cm.saintjean.deliberation.academic.dto;

import java.util.List;

/** Complete school-scoped academic structure for Admin configuration (PB-11 slice). */
public record AcademicStructureResponse(
    List<SchoolOption> schools,
    List<CycleOption> cycles,
    List<ProgrammeOption> programmes,
    List<SpecialisationOption> specialisations,
    List<LevelOption> levels,
    List<CohortResponse> cohorts,
    List<CurriculumSemesterOption> semesters
) {
    public record SchoolOption(Long id, String code, String libelle) { }

    public record CycleOption(Long id, Long ecoleId, String ecoleCode, String code, String libelle) { }

    public record ProgrammeOption(Long id, Long ecoleId, String ecoleCode, String libelle) { }

    public record SpecialisationOption(Long id, Long filiereId, String filiereLibelle, String ecoleCode,
                                       String libelle) { }

    public record LevelOption(Long id, Long ecoleId, String ecoleCode, int numero, String libelle) { }

    /** A semester of the curriculum: two per level, numbered S1 to S10 across the levels of the school. */
    public record CurriculumSemesterOption(Long id, Long levelId, Long ecoleId, String ecoleCode, int levelNumber,
                                           String levelLibelle, int rang, int numero, String libelle) { }
    public record CohortResponse(Long id, String libelle, String ecoleCode, Long cycleId, String cycleCode,
                                 String cycleLibelle, Long filiereId, String filiereLibelle,
                                 Long specialiteId, String specialiteLibelle, int niveau) { }
}
