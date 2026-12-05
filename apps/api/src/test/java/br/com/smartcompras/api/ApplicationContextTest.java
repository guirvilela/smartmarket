package br.com.smartcompras.api;

import java.util.List;

import br.com.smartcompras.api.support.ApiIntegrationTest;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;

@ApiIntegrationTest
class ApplicationContextTest {

	@Autowired
	private JdbcClient jdbc;

	@Test
	void runsAgainstPostgres16() {
		Integer version = this.jdbc.sql("SELECT current_setting('server_version_num')::int").query(Integer.class).single();
		assertThat(version).isBetween(160000, 169999);
	}

	@Test
	void flywayBaselineIsApplied() {
		List<String> versions = this.jdbc.sql("SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank")
			.query(String.class)
			.list();
		assertThat(versions).startsWith("1");
	}

	@Test
	void matchingExtensionsAreInstalled() {
		List<String> extensions = this.jdbc.sql("SELECT extname FROM pg_extension").query(String.class).list();
		assertThat(extensions).contains("pg_trgm", "unaccent");

		Double similarity = this.jdbc.sql("SELECT similarity('ARROZ TIO JOAO 5KG', 'ARROZ TIO JOAO 5 KG')")
			.query(Double.class)
			.single();
		assertThat(similarity).isGreaterThan(0.5);

		String folded = this.jdbc.sql("SELECT unaccent('AÇÚCAR UNIÃO')").query(String.class).single();
		assertThat(folded).isEqualTo("ACUCAR UNIAO");
	}

}
