package br.com.smartcompras.api.shared.web;

import org.junit.jupiter.api.Test;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;

import static org.assertj.core.api.Assertions.assertThat;

class ApiExceptionHandlerTest {

	private final ApiExceptionHandler handler = new ApiExceptionHandler();

	@Test
	void unexpectedExceptionsNeverLeakInternalDetails() {
		MockHttpServletRequest request = request("/api/v1/invoices");
		ResponseEntity<ProblemDetail> response = this.handler
			.handleUnexpected(new IllegalStateException("connection to db-internal-host failed"), request);
		assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
		ProblemDetail body = response.getBody();
		assertThat(body).isNotNull();
		assertThat(body.getDetail()).isEqualTo(ApiExceptionHandler.INTERNAL_ERROR_DETAIL);
		assertThat(body.toString()).doesNotContain("db-internal-host");
		assertThat(body.getInstance()).hasPath("/api/v1/invoices");
		assertThat(body.getProperties()).containsEntry("requestId", "req-1");
	}

	@Test
	void missingCredentialsProduceBareBearerChallenge() {
		ResponseEntity<ProblemDetail> response = this.handler
			.handleAuthentication(new InsufficientAuthenticationException("Full authentication is required"), request("/api/v1/me"));
		assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
		assertThat(response.getHeaders().getFirst(HttpHeaders.WWW_AUTHENTICATE)).isEqualTo("Bearer");
		assertThat(response.getBody()).isNotNull();
		assertThat(response.getBody().getDetail()).isEqualTo(ApiExceptionHandler.UNAUTHORIZED_DETAIL);
	}

	@Test
	void invalidTokenProducesInvalidTokenChallengeWithoutDescription() {
		ResponseEntity<ProblemDetail> response = this.handler.handleAuthentication(
				new InvalidBearerTokenException("Jwt expired at 2026-12-04T11:00:00Z"), request("/api/v1/me"));
		assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
		assertThat(response.getHeaders().getFirst(HttpHeaders.WWW_AUTHENTICATE)).isEqualTo("Bearer error=\"invalid_token\"");
		assertThat(response.getBody()).isNotNull();
		assertThat(response.getBody().toString()).doesNotContain("expired at");
	}

	private static MockHttpServletRequest request(String uri) {
		MockHttpServletRequest request = new MockHttpServletRequest("GET", uri);
		request.setAttribute(RequestIdFilter.ATTRIBUTE, "req-1");
		return request;
	}

}
