package ua.cdu.edu.fotius.fspm.valorant.analytics;

import io.micronaut.http.HttpStatus;
import io.micronaut.http.client.HttpClient;
import io.micronaut.http.client.annotation.Client;
import io.micronaut.test.extensions.junit5.annotation.MicronautTest;
import jakarta.inject.Inject;
import org.jdbi.v3.core.Jdbi;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ua.cdu.edu.fotius.fspm.valorant.analytics.infrastructure.rest.HealthController;

import static org.junit.jupiter.api.Assertions.assertEquals;

@MicronautTest
class HealthControllerTest {

    @Inject
    @Client("/")
    HttpClient client;

    @Test
    @DisplayName("GIVEN running service WHEN health is requested without a token THEN 200 UP")
    void testHealthReturns200() {
        var res = client.toBlocking().exchange("/api/v1/health", String.class);
        assertEquals(HttpStatus.OK, res.getStatus());
        assertEquals("{\"status\":\"UP\"}", res.body());
    }

    @Test
    @DisplayName("GIVEN unreachable database WHEN health is requested THEN 503 DOWN")
    void testHealthWithoutDatabaseReturns503() {
        var controller = new HealthController(Jdbi.create("jdbc:postgresql://localhost:1/no_db"));
        var res = controller.health();
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, res.getStatus());
        assertEquals("DOWN", res.body().status());
    }
}
