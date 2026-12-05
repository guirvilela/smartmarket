package br.com.smartcompras.api;

import java.nio.file.Path;

import br.com.smartcompras.api.support.EmbeddedPostgresServer;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.jdbc.autoconfigure.JdbcConnectionDetails;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;

/**
 * Runs the API locally without Docker: starts an embedded PostgreSQL whose data lives in
 * {@code apps/api/.local/pgdata} (kept between runs) and boots the application with the {@code dev} profile.
 *
 * <p>Usage: {@code ./mvnw spring-boot:test-run} (or run this class from the IDE) with
 * {@code FIREBASE_PROJECT_ID} set in the environment. Connect external tools to
 * {@code jdbc:postgresql://localhost:54329/postgres} (user/password {@code postgres}).
 */
public final class LocalDevApplication {

	static final int LOCAL_PORT = 54329;

	static final Path DATA_DIRECTORY = Path.of(".local", "pgdata").toAbsolutePath();

	private LocalDevApplication() {
	}

	public static void main(String[] args) {
		SpringApplication.from(SmartComprasApiApplication::main)
			.with(LocalPostgresConfiguration.class)
			.withAdditionalProfiles("dev")
			.run(args);
	}

	@TestConfiguration(proxyBeanMethods = false)
	static class LocalPostgresConfiguration {

		@Bean(destroyMethod = "close")
		EmbeddedPostgres localPostgres() {
			return EmbeddedPostgresServer.persistent(DATA_DIRECTORY, LOCAL_PORT);
		}

		@Bean
		JdbcConnectionDetails localJdbcConnectionDetails(EmbeddedPostgres postgres) {
			return new JdbcConnectionDetails() {

				@Override
				public String getJdbcUrl() {
					return EmbeddedPostgresServer.jdbcUrl(postgres);
				}

				@Override
				public String getUsername() {
					return EmbeddedPostgresServer.USERNAME;
				}

				@Override
				public String getPassword() {
					return EmbeddedPostgresServer.PASSWORD;
				}

			};
		}

	}

}
