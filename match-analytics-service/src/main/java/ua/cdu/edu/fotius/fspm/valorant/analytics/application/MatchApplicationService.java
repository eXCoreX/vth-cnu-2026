package ua.cdu.edu.fotius.fspm.valorant.analytics.application;

import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import io.micronaut.http.HttpStatus;
import io.micronaut.http.client.exceptions.HttpClientResponseException;
import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import ua.cdu.edu.fotius.fspm.valorant.analytics.domain.exception.DomainException;
import ua.cdu.edu.fotius.fspm.valorant.analytics.domain.model.Match;
import ua.cdu.edu.fotius.fspm.valorant.analytics.domain.model.MatchHistoryItem;
import ua.cdu.edu.fotius.fspm.valorant.analytics.domain.model.MatchStats;
import ua.cdu.edu.fotius.fspm.valorant.analytics.domain.model.RatingChange;
import ua.cdu.edu.fotius.fspm.valorant.analytics.domain.repository.MatchRepository;
import ua.cdu.edu.fotius.fspm.valorant.analytics.infrastructure.client.RankCalculatorClient;
import ua.cdu.edu.fotius.fspm.valorant.analytics.infrastructure.client.RosterServiceClient;

@Singleton
public class MatchApplicationService {

    private static final Logger log = LoggerFactory.getLogger(MatchApplicationService.class);

    private final MatchRepository matchRepository;
    private final RankCalculatorClient rankClient;
    private final RosterServiceClient rosterClient;

    @Inject
    public MatchApplicationService(MatchRepository matchRepository, RankCalculatorClient rankClient, RosterServiceClient rosterClient) {
        this.matchRepository = matchRepository;
        this.rankClient = rankClient;
        this.rosterClient = rosterClient;
    }

    public Match submitMatch(String rosterId, String playerId, String mapName, MatchStats stats, String token) {
        Match.ensureRosterAllowsSubmission(rosterId, fetchRosterStatus(rosterId, token));

        Match match = Match.create(rosterId, playerId, mapName, stats, calculateRating(stats));

        // Archive first: if it fails, no match is saved. If saving fails, the archive is undone.
        archiveRoster(rosterId, token);
        try {
            matchRepository.save(match);
        } catch (Exception e) {
            undoArchive(rosterId, token);
            throw new MatchNotSavedException(e);
        }

        log.info("Match recorded: matchId={}, rosterId={}, deltaRR={}", match.id(), rosterId, match.rating().deltaRR());
        return match;
    }

    public List<MatchHistoryItem> getMatchHistory(String playerId) {
        return matchRepository.findHistoryByPlayerId(playerId);
    }

    private String fetchRosterStatus(String rosterId, String token) {
        RosterServiceClient.RosterResponse roster;
        try {
            roster = rosterClient.getRoster(rosterId, token);
        } catch (Exception e) {
            throw new RosterUnavailableException("Could not verify roster status for roster " + rosterId + ": " + e.getMessage());
        }
        // Micronaut's declarative client returns null when the service answers 404
        if (roster == null) {
            throw new RosterUnavailableException("Roster not found for roster " + rosterId);
        }
        return roster.status();
    }

    private RatingChange calculateRating(MatchStats stats) {
        var response = rankClient.calculateRating(new RankCalculatorClient.RankCalculationRequest(
            stats.isWin(), stats.roundMargin(), stats.kills(),
            stats.deaths(), stats.assists(), stats.combatScore(), stats.isAfk()
        ));
        return new RatingChange(response.deltaRR(), response.tierStatus());
    }

    private void archiveRoster(String rosterId, String token) {
        try {
            rosterClient.archiveRoster(rosterId, token);
        } catch (Exception e) {
            log.warn("Failed to archive roster {}: {}", rosterId, e.getMessage());
            // Someone else submitted a match for this roster between our check and this call
            if (e instanceof HttpClientResponseException http && http.getStatus() == HttpStatus.CONFLICT) {
                throw new DomainException("MATCH_ALREADY_SUBMITTED", "Match already submitted for roster " + rosterId);
            }
            throw new RosterUnavailableException("Failed to archive roster " + rosterId + ": " + e.getMessage());
        }
    }

    private void undoArchive(String rosterId, String token) {
        try {
            rosterClient.unarchiveRoster(rosterId, token);
            log.info("Compensated: roster {} unarchived", rosterId);
        } catch (Exception e) {
            log.warn("Compensation failed for roster {}: {}", rosterId, e.getMessage());
        }
    }
}
