package br.com.smartcompras.api.support;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;

import org.springframework.boot.test.util.TestPropertyValues;
import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;

/**
 * Points the application at the shared embedded PostgreSQL and the stubbed Supabase JWK set. Using one
 * initializer for every integration test keeps the Spring test context cacheable across test classes.
 */
public class TestInfrastructureInitializer implements ApplicationContextInitializer<ConfigurableApplicationContext> {

	@Override
	public void initialize(ConfigurableApplicationContext context) {
		EmbeddedPostgres postgres = EmbeddedPostgresServer.shared();
		FirebaseJwksStub jwks = FirebaseJwksStub.shared();
		TestPropertyValues
			.of("spring.datasource.url=" + EmbeddedPostgresServer.jdbcUrl(postgres),
					"spring.datasource.username=" + EmbeddedPostgresServer.USERNAME,
					"spring.datasource.password=" + EmbeddedPostgresServer.PASSWORD,
					"smartcompras.security.supabase.jwk-set-uri=" + jwks.jwkSetUri())
			.applyTo(context);
	}

}
