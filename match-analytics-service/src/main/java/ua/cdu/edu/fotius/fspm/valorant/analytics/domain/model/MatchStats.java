package ua.cdu.edu.fotius.fspm.valorant.analytics.domain.model;

import ua.cdu.edu.fotius.fspm.valorant.analytics.domain.exception.DomainException;

public record MatchStats(boolean isWin, int roundMargin, int kills, int deaths, int assists, int combatScore, boolean isAfk) {

    public MatchStats {
        if (roundMargin < 1 || roundMargin > 13) {
            throw new DomainException("INVALID_ROUND_MARGIN", "Round margin must be between 1 and 13");
        }
        if (kills < 0 || deaths < 0 || assists < 0 || combatScore < 0) {
            throw new DomainException("INVALID_MATCH_STATS", "Match statistics cannot be negative");
        }
    }

    public String result() {
        return isWin ? "WIN" : "LOSS";
    }
}
