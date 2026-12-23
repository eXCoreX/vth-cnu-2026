package ua.cdu.edu.fotius.fspm.valorant.analytics.infrastructure.rest;

import org.jdbi.v3.core.Jdbi;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import io.micronaut.http.HttpResponse;
import io.micronaut.http.annotation.Controller;
import io.micronaut.http.annotation.Get;
import io.micronaut.scheduling.TaskExecutors;
import io.micronaut.scheduling.annotation.ExecuteOn;
import io.micronaut.serde.annotation.Serdeable;
import jakarta.inject.Inject;

@Controller("/api/v1/health")
public class HealthController {

    private static final Logger log = LoggerFactory.getLogger(HealthController.class);

    private final Jdbi jdbi;

    @Inject
    public HealthController(Jdbi jdbi) {
        this.jdbi = jdbi;
    }

    @Serdeable public record HealthDto(String status) {}

    @ExecuteOn(TaskExecutors.BLOCKING)
    @Get
    public HttpResponse<HealthDto> health() {
        try {
            jdbi.useHandle(handle -> handle.execute("SELECT 1"));
            return HttpResponse.ok(new HealthDto("UP"));
        } catch (Exception e) {
            log.error("Health check failed: database is unavailable", e);
            return HttpResponse.<HealthDto>serverError(new HealthDto("DOWN")).status(503);
        }
    }
}
