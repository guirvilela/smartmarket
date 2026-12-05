package br.com.smartcompras.api.shared.security;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;

import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimNames;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;

/**
 * Claim checks required by Firebase for ID tokens verified with a third-party JWT library:
 * {@code exp} in the future, {@code iat} and {@code auth_time} in the past, {@code aud} equal to the
 * project id, {@code iss} equal to {@code https://securetoken.google.com/<project-id>} and a non-empty
 * {@code sub} (the user uid). Signature and {@code alg} are enforced by the decoder.
 */
public final class FirebaseTokenValidators {

	static final String AUTH_TIME_CLAIM = "auth_time";

	private static final int MAX_SUBJECT_LENGTH = 128;

	private static final String INVALID_TOKEN_URI = "https://tools.ietf.org/html/rfc6750#section-3.1";

	private FirebaseTokenValidators() {
	}

	public static OAuth2TokenValidator<Jwt> create(FirebaseProperties properties) {
		return create(properties, Clock.systemUTC());
	}

	public static OAuth2TokenValidator<Jwt> create(FirebaseProperties properties, Clock clock) {
		Duration skew = properties.clockSkew();
		JwtTimestampValidator timestampValidator = new JwtTimestampValidator(skew);
		timestampValidator.setClock(clock);
		return new DelegatingOAuth2TokenValidator<>(timestampValidator, new JwtIssuerValidator(properties.issuer()),
				audience(properties.projectId()), subject(), issuedAt(clock, skew), authTime(clock, skew));
	}

	public static OAuth2TokenValidator<Jwt> audience(String projectId) {
		return new JwtClaimValidator<Collection<String>>(JwtClaimNames.AUD,
				(aud) -> aud != null && aud.contains(projectId));
	}

	public static OAuth2TokenValidator<Jwt> subject() {
		return (jwt) -> {
			String subject = jwt.getSubject();
			if (subject == null || subject.isBlank() || subject.length() > MAX_SUBJECT_LENGTH) {
				return failure("The sub claim must be a non-empty user id");
			}
			return OAuth2TokenValidatorResult.success();
		};
	}

	public static OAuth2TokenValidator<Jwt> issuedAt(Clock clock, Duration skew) {
		return (jwt) -> {
			Instant issuedAt = jwt.getIssuedAt();
			if (issuedAt == null) {
				return failure("The iat claim is required");
			}
			if (issuedAt.isAfter(Instant.now(clock).plus(skew))) {
				return failure("The iat claim must not be in the future");
			}
			return OAuth2TokenValidatorResult.success();
		};
	}

	public static OAuth2TokenValidator<Jwt> authTime(Clock clock, Duration skew) {
		return (jwt) -> {
			Instant authTime = jwt.getClaimAsInstant(AUTH_TIME_CLAIM);
			if (authTime == null) {
				return failure("The auth_time claim is required");
			}
			if (authTime.isAfter(Instant.now(clock).plus(skew))) {
				return failure("The auth_time claim must not be in the future");
			}
			return OAuth2TokenValidatorResult.success();
		};
	}

	private static OAuth2TokenValidatorResult failure(String description) {
		return OAuth2TokenValidatorResult
			.failure(new OAuth2Error(OAuth2ErrorCodes.INVALID_TOKEN, description, INVALID_TOKEN_URI));
	}

}
