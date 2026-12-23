package ua.cdu.edu.fotius.fspm.valorant.rank;

import io.micronaut.http.HttpStatus;
import io.micronaut.http.client.HttpClient;
import io.micronaut.http.client.annotation.Client;
import io.micronaut.test.extensions.junit5.annotation.MicronautTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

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

}
