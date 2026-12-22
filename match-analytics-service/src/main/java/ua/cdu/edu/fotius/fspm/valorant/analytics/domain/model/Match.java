package ua.cdu.edu.fotius.fspm.valorant.analytics.domain.model;

import java.util.Objects;
import java.util.UUID;

import ua.cdu.edu.fotius.fspm.valorant.analytics.domain.exception.DomainException;

public record Match(String id, String rosterId, String playerId, String mapName, MatchStats stats, RatingChange rating) {

    public Match {
        Objects.requireNonNull(id, "Match id cannot be null");
        Objects.requireNonNull(stats, "Match stats cannot be null");
        Objects.requireNonNull(rating, "Rating change cannot be null");
        requireText(rosterId, "rosterId");
        requireText(playerId, "playerId");
        requireText(mapName, "mapName");
    }

    public static Match create(String rosterId, String playerId, String mapName, MatchStats stats, RatingChange rating) {
        return new Match(UUID.randomUUID().toString(), rosterId, playerId, mapName, stats, rating);
    }

    /** A match can be submitted only once, and only for a LOCKED roster. */
    public static void ensureRosterAllowsSubmission(String rosterId, String rosterStatus) {
        if ("ARCHIVED".equals(rosterStatus)) {
            throw new DomainException("MATCH_ALREADY_SUBMITTED", "Match already submitted for roster " + rosterId);
        }
        if (!"LOCKED".equals(rosterStatus)) {
            throw new DomainException("ROSTER_NOT_LOCKED",
                "Roster must be LOCKED before match submission (current status: " + rosterStatus + ")");
        }
    }

    private static void requireText(String value, String field) {
        if (value == null || value.isBlank()) {
            throw new DomainException("INVALID_MATCH", field + " is required");
        }
    }
}
