package br.com.smartcompras.api.shared.security;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.function.Supplier;
import java.util.stream.Stream;

import br.com.smartcompras.api.support.ApiIntegrationTest;
import br.com.smartcompras.api.support.FirebaseJwksStub;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import static org.assertj.core.api.Assertions.assertThat;

@ApiIntegrationTest
class SecurityIntegrationTest {

	private static final String ME = "/api/v1/me";

	private static final FirebaseJwksStub JWKS = FirebaseJwksStub.shared();

	@Autowired
	private MockMvcTester mvc;

	@Test
	void healthProbeIsPublic() {
		assertThat(this.mvc.get().uri("/actuator/health")).hasStatusOk()
			.bodyJson()
			.extractingPath("$.status")
			.isEqualTo("UP");
	}

	@Test
	void healthDetailsAreHiddenOutsideDev() {
		assertThat(this.mvc.get().uri("/actuator/health")).hasStatusOk().bodyJson().doesNotHavePath("$.components");
	}

	@Test
	void otherActuatorEndpointsAreNotExposed() {
		assertThat(this.mvc.get().uri("/actuator/env").header(HttpHeaders.AUTHORIZATION, bearer(JWKS.validToken())))
			.hasStatus(HttpStatus.FORBIDDEN);
	}

	@Test
	void apiWithoutTokenIsRejectedWithProblemDetail() {
		MvcTestResult result = this.mvc.get().uri(ME).exchange();
		assertThat(result).hasStatus(HttpStatus.UNAUTHORIZED)
			.hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
			.hasHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
		assertThat(result).bodyJson().extractingPath("$.status").isEqualTo(401);
		assertThat(result).bodyJson().extractingPath("$.detail").isEqualTo("Autenticação necessária: envie um token de acesso válido.");
		assertThat(result).bodyJson().extractingPath("$.instance").isEqualTo(ME);
		assertThat(result).bodyJson().extractingPath("$.requestId").asString().isNotBlank();
	}

	@Test
	void validFirebaseTokenReturnsCaller() {
		MvcTestResult result = this.mvc.get().uri(ME).header(HttpHeaders.AUTHORIZATION, bearer(JWKS.validToken())).exchange();
		assertThat(result).hasStatusOk().hasContentTypeCompatibleWith(MediaType.APPLICATION_JSON);
		assertThat(result).bodyJson().extractingPath("$.uid").isEqualTo("uid-test-user");
		assertThat(result).bodyJson().extractingPath("$.email").isEqualTo("tester@example.com");
		assertThat(result).bodyJson().extractingPath("$.emailVerified").isEqualTo(true);
		assertThat(result).bodyJson().extractingPath("$.signInProvider").isEqualTo("password");
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("rejectedTokens")
	void malformedOrForgedTokensAreRejected(String description, Supplier<String> token) {
		MvcTestResult result = this.mvc.get().uri(ME).header(HttpHeaders.AUTHORIZATION, bearer(token.get())).exchange();
		assertThat(result).hasStatus(HttpStatus.UNAUTHORIZED)
			.hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
			.hasHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer error=\"invalid_token\"");
		assertThat(result).bodyJson().extractingPath("$.status").isEqualTo(401);
	}

	static Stream<Arguments> rejectedTokens() {
		Instant now = Instant.now();
		return Stream.of(
				Arguments.of("expired", supplier(() -> JWKS.token((claims) -> claims
					.issueTime(Date.from(now.minus(3, ChronoUnit.HOURS)))
					.claim("auth_time", now.minus(3, ChronoUnit.HOURS).getEpochSecond())
					.expirationTime(Date.from(now.minus(2, ChronoUnit.HOURS)))))),
				Arguments.of("issued in the future", supplier(() -> JWKS.token((claims) -> claims
					.issueTime(Date.from(now.plus(10, ChronoUnit.MINUTES)))))),
				Arguments.of("auth_time in the future", supplier(() -> JWKS.token((claims) -> claims
					.claim("auth_time", now.plus(10, ChronoUnit.MINUTES).getEpochSecond())))),
				Arguments.of("missing auth_time", supplier(() -> JWKS.token((claims) -> claims.claim("auth_time", null)))),
				Arguments.of("audience of another project", supplier(() -> JWKS.token((claims) -> claims.audience("other-project")))),
				Arguments.of("issuer of another project", supplier(() -> JWKS.token((claims) -> claims
					.issuer("https://securetoken.google.com/other-project")))),
				Arguments.of("empty subject", supplier(() -> JWKS.token((claims) -> claims.subject("")))),
				Arguments.of("signed by an unknown key", supplier(JWKS::tokenSignedByUnknownKey)),
				Arguments.of("symmetric algorithm", supplier(JWKS::tokenWithSymmetricAlgorithm)),
				Arguments.of("garbage", supplier(() -> "not-a-jwt")));
	}

	@Test
	void unknownApiPathWithValidTokenIsNotFoundProblem() {
		MvcTestResult result = this.mvc.get()
			.uri("/api/v1/does-not-exist")
			.header(HttpHeaders.AUTHORIZATION, bearer(JWKS.validToken()))
			.exchange();
		assertThat(result).hasStatus(HttpStatus.NOT_FOUND).hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON);
		assertThat(result).bodyJson().extractingPath("$.requestId").asString().isNotBlank();
	}

	@Test
	void pathsOutsideTheApiAreDeniedEvenWhenAuthenticated() {
		assertThat(this.mvc.get().uri("/anything")).hasStatus(HttpStatus.UNAUTHORIZED);
		assertThat(this.mvc.get().uri("/anything").header(HttpHeaders.AUTHORIZATION, bearer(JWKS.validToken())))
			.hasStatus(HttpStatus.FORBIDDEN)
			.hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON);
	}

	@Test
	void apiDocsAreUnavailableWhenDisabled() {
		assertThat(this.mvc.get().uri("/v3/api-docs")).hasStatus(HttpStatus.UNAUTHORIZED);
		assertThat(this.mvc.get().uri("/swagger-ui/index.html")).hasStatus(HttpStatus.UNAUTHORIZED);
	}

	@Test
	void hardeningHeadersAreSentOnEveryResponse() {
		MvcTestResult result = this.mvc.get().uri(ME).header(HttpHeaders.AUTHORIZATION, bearer(JWKS.validToken())).exchange();
		assertThat(result).hasHeader("X-Content-Type-Options", "nosniff")
			.hasHeader("X-Frame-Options", "DENY")
			.hasHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
			.hasHeader("Referrer-Policy", "no-referrer")
			.hasHeader(HttpHeaders.CACHE_CONTROL, "no-cache, no-store, max-age=0, must-revalidate")
			.containsHeader("X-Request-Id");
		assertThat(result).hasStatusOk();
	}

	@Test
	void wellFormedClientRequestIdIsEchoed() {
		assertThat(this.mvc.get().uri("/actuator/health").header("X-Request-Id", "mobile-42.abc_XYZ"))
			.hasHeader("X-Request-Id", "mobile-42.abc_XYZ");
	}

	@Test
	void malformedClientRequestIdIsReplaced() {
		MvcTestResult result = this.mvc.get().uri("/actuator/health").header("X-Request-Id", "bad id\r\ninjected: x").exchange();
		assertThat(result).headers().hasHeaderSatisfying("X-Request-Id", (values) -> assertThat(values).singleElement()
			.asString()
			.matches("[0-9a-f-]{36}"));
	}

	private static String bearer(String token) {
		return "Bearer " + token;
	}

	private static Supplier<String> supplier(Supplier<String> supplier) {
		return supplier;
	}

}
