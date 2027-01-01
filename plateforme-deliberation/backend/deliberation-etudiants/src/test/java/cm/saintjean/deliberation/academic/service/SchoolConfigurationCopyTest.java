package cm.saintjean.deliberation.academic.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import cm.saintjean.deliberation.identity.service.RoleService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

/** PB-64 Step 5: passing rule code/label rewriting when copying a school configuration. */
class SchoolConfigurationCopyTest {

    private JdbcTemplate jdbc;
    private SchoolConfigurationCopy copy;

    @BeforeEach
    void setUp() {
        jdbc = mock(JdbcTemplate.class);
        copy = new SchoolConfigurationCopy(jdbc, mock(RoleService.class));
        when(jdbc.queryForObject(anyString(), eq(Long.class), anyString(), eq(1))).thenReturn(0L);
    }

    @Test
    void replacesSourcePrefixOrAddsTargetPrefixOnRuleCode() {
        assertEquals("FMSB_LIC_N1_N2", copy.freeRuleCode("SRC_LIC_N1_N2", "SRC", "FMSB", 5L, 12L, 1));
        assertEquals("FMSB_ING_N1_N2", copy.freeRuleCode("ING_N1_N2", "SRC", "FMSB", 5L, 13L, 1));
    }

    @Test
    void fallsBackToSchoolAndRuleIdWhenCodeIsTooLongOrTaken() {
        String longCode = "VERY_LONG_RULE_CODE_THAT_EXCEEDS_LIMIT_38";
        assertEquals("E7_R99", copy.freeRuleCode(longCode, "SRC", "TARGET", 7L, 99L, 1));

        when(jdbc.queryForObject(anyString(), eq(Long.class), eq("NEW_LIC_N1"), eq(1))).thenReturn(1L);
        assertEquals("E8_R42", copy.freeRuleCode("SRC_LIC_N1", "SRC", "NEW", 8L, 42L, 1));

        when(jdbc.queryForObject(anyString(), eq(Long.class), eq("E8_R42"), eq(1))).thenReturn(1L);
        assertEquals("E8_R42_2", copy.freeRuleCode("SRC_LIC_N1", "SRC", "NEW", 8L, 42L, 1));
    }

    @Test
    void rewritesLeadingSchoolCodeInRuleLabelWithoutTouchingOtherWords() {
        assertEquals("FMSB Licence N1 vers N2",
            SchoolConfigurationCopy.rewriteRuleLabel("SRC Licence N1 vers N2", "SRC", "FMSB"));
        assertEquals("Engineering N1 vers N2",
            SchoolConfigurationCopy.rewriteRuleLabel("Engineering N1 vers N2", "EN", "FMSB"));
    }
}
