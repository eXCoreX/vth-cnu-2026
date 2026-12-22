package ua.cdu.edu.fotius.fspm.valorant.analytics.application;

public class MatchNotSavedException extends RuntimeException {
    public MatchNotSavedException(Throwable cause) {
        super("Failed to persist match: " + cause.getMessage(), cause);
    }
}
