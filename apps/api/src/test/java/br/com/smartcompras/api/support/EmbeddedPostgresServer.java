package br.com.smartcompras.api.support;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Path;
import java.time.Duration;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;

/**
 * Real PostgreSQL 16 process started from the binaries shipped as Maven artifacts. No Docker, no admin
 * rights and no virtualization are required, which is what makes the test suite runnable on locked-down
 * workstations and on CI agents alike.
 */
public final class EmbeddedPostgresServer {

	public static final String USERNAME = "postgres";

	public static final String PASSWORD = "postgres";

	public static final String DATABASE = "postgres";

	private static final Duration STARTUP_WAIT = Duration.ofSeconds(60);

	private static EmbeddedPostgres sharedInstance;

	private EmbeddedPostgresServer() {
	}

	/**
	 * Returns the server shared by every test in this JVM, starting it on first use with a throw-away data
	 * directory. The JVM shutdown hook registered by the library stops the process.
	 */
	public static synchronized EmbeddedPostgres shared() {
		if (sharedInstance == null) {
			// Throw-away data: trading durability for speed is safe here.
			sharedInstance = start(EmbeddedPostgres.builder().setServerConfig("fsync", "off"));
		}
		return sharedInstance;
	}

	/**
	 * Starts a server whose data survives restarts, for local development.
	 */
	public static EmbeddedPostgres persistent(Path dataDirectory, int port) {
		return start(EmbeddedPostgres.builder()
			.setDataDirectory(dataDirectory)
			.setCleanDataDirectory(false)
			.setPort(port));
	}

	public static String jdbcUrl(EmbeddedPostgres postgres) {
		return "jdbc:postgresql://localhost:" + postgres.getPort() + "/" + DATABASE;
	}

	private static EmbeddedPostgres start(EmbeddedPostgres.Builder builder) {
		try {
			return builder.setPGStartupWait(STARTUP_WAIT)
				.setServerConfig("timezone", "UTC")
				.setLocaleConfig("encoding", "UTF-8")
				.start();
		}
		catch (IOException ex) {
			throw new UncheckedIOException("Could not start embedded PostgreSQL", ex);
		}
	}

}
