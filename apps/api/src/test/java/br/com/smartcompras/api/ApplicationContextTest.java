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
	void sharedCatalogAndPurchaseHistorySchemaIsApplied() {
		List<String> tables = this.jdbc.sql("SELECT table_name FROM information_schema.tables "
				+ "WHERE table_schema = 'public'")
			.query(String.class)
			.list();
		assertThat(tables).contains("stores", "products", "product_identifiers", "nfce_import_registry", "invoices",
				"invoice_items", "fiscal_documents", "product_price_observations");

		List<String> versions = this.jdbc.sql("SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank")
			.query(String.class)
			.list();
		assertThat(versions).contains("2");
	}

	@Test
	void nfceFingerprintIsUniqueAcrossAllUsers() {
		this.jdbc.sql("""
				DO $$
				DECLARE
				    fingerprint_value bytea := decode(repeat('a5', 32), 'hex');
				BEGIN
				    BEGIN
				        INSERT INTO nfce_import_registry (id, access_key_fingerprint)
				        VALUES (gen_random_uuid(), fingerprint_value);
				        INSERT INTO nfce_import_registry (id, access_key_fingerprint)
				        VALUES (gen_random_uuid(), fingerprint_value);
				        RAISE EXCEPTION 'duplicate fingerprint was accepted';
				    EXCEPTION WHEN unique_violation THEN
				        NULL;
				    END;
				END $$;
				""")
			.update();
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
