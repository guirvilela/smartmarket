package br.com.smartcompras.api.shared.security;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.function.Consumer;

import org.junit.jupiter.api.Test;

import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;

import static org.assertj.core.api.Assertions.assertThat;

class FirebaseTokenValidatorsTest {

	private static final Instant NOW = Instant.parse("2026-12-04T12:00:00Z");

	private static final Clock CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);

	private static final Duration SKEW = Duration.ofSeconds(60);

	private static final FirebaseProperties PROPERTIES = new FirebaseProperties("smart-compras-test",
			"http://localhost/jwks", SKEW);

	private final OAuth2TokenValidator<Jwt> validator = FirebaseTokenValidators.create(PROPERTIES, CLOCK);

	@Test
	void issuerIsDerivedFromProjectId() {
		assertThat(PROPERTIES.issuer()).isEqualTo("https://securetoken.google.com/smart-compras-test");
	}

	@Test
	void acceptsTokenWithAllFirebaseClaims() {
		assertThat(this.validator.validate(jwt((claims) -> {
		})).hasErrors()).isFalse();
	}

	@Test
	void toleratesClockSkewOnTimeClaims() {
		Jwt jwt = jwt((claims) -> claims.issuedAt(NOW.plusSeconds(30)).claim("auth_time", NOW.plusSeconds(30).getEpochSecond()));
		assertThat(this.validator.validate(jwt).hasErrors()).isFalse();
	}

	@Test
	void rejectsAudienceWithoutProjectId() {
		assertRejected(jwt((claims) -> claims.audience(List.of("other-project"))));
		assertRejected(jwt((claims) -> claims.audience(List.of())));
	}

	@Test
	void rejectsWrongIssuer() {
		assertRejected(jwt((claims) -> claims.issuer("https://securetoken.google.com/other-project")));
		assertRejected(jwt((claims) -> claims.issuer("https://accounts.google.com")));
	}

	@Test
	void rejectsExpiredToken() {
		assertRejected(jwt((claims) -> claims.issuedAt(NOW.minus(Duration.ofHours(2)))
			.claim("auth_time", NOW.minus(Duration.ofHours(2)).getEpochSecond())
			.expiresAt(NOW.minus(Duration.ofMinutes(5)))));
	}

	@Test
	void rejectsIssuedAtInTheFuture() {
		assertRejected(jwt((claims) -> claims.issuedAt(NOW.plus(Duration.ofMinutes(5)))));
	}

	@Test
	void rejectsMissingOrFutureAuthTime() {
		assertRejected(jwt((claims) -> claims.claims((map) -> map.remove("auth_time"))));
		assertRejected(jwt((claims) -> claims.claim("auth_time", NOW.plus(Duration.ofMinutes(5)).getEpochSecond())));
	}

	@Test
	void rejectsBlankOrOversizedSubject() {
		assertRejected(jwt((claims) -> claims.subject(" ")));
		assertRejected(jwt((claims) -> claims.subject("x".repeat(129))));
	}

	private void assertRejected(Jwt jwt) {
		OAuth2TokenValidatorResult result = this.validator.validate(jwt);
		assertThat(result.hasErrors()).isTrue();
		assertThat(result.getErrors()).allSatisfy((error) -> assertThat(error.getErrorCode()).isEqualTo("invalid_token"));
	}

	private static Jwt jwt(Consumer<Jwt.Builder> customizer) {
		Jwt.Builder builder = Jwt.withTokenValue("opaque")
			.header("alg", "RS256")
			.header("kid", "trusted-key-1")
			.issuer(PROPERTIES.issuer())
			.audience(List.of(PROPERTIES.projectId()))
			.subject("uid-test-user")
			.issuedAt(NOW.minusSeconds(5))
			.expiresAt(NOW.plus(Duration.ofHours(1)))
			.claim("auth_time", NOW.minusSeconds(5).getEpochSecond());
		customizer.accept(builder);
		return builder.build();
	}

}
