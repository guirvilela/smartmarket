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

public final class SupabaseTokenValidators {

	private static final int MAX_SUBJECT_LENGTH = 128;

	private static final String INVALID_TOKEN_URI = "https://tools.ietf.org/html/rfc6750#section-3.1";

	private SupabaseTokenValidators() {
	}

	public static OAuth2TokenValidator<Jwt> create(SupabaseProperties properties) {
		return create(properties, Clock.systemUTC());
	}

	public static OAuth2TokenValidator<Jwt> create(SupabaseProperties properties, Clock clock) {
		Duration skew = properties.clockSkew();
		JwtTimestampValidator timestampValidator = new JwtTimestampValidator(skew);
		timestampValidator.setClock(clock);
		return new DelegatingOAuth2TokenValidator<>(timestampValidator, new JwtIssuerValidator(properties.issuer()),
				audience(properties.audience()), subject(), issuedAt(clock, skew));
	}

	private static OAuth2TokenValidator<Jwt> audience(String audience) {
		return new JwtClaimValidator<Collection<String>>(JwtClaimNames.AUD,
				claim -> claim != null && claim.contains(audience));
	}

	private static OAuth2TokenValidator<Jwt> subject() {
		return jwt -> {
			String subject = jwt.getSubject();
			if (subject == null || subject.isBlank() || subject.length() > MAX_SUBJECT_LENGTH) {
				return failure("The sub claim must be a non-empty user id");
			}
			return OAuth2TokenValidatorResult.success();
		};
	}

	private static OAuth2TokenValidator<Jwt> issuedAt(Clock clock, Duration skew) {
		return jwt -> {
			Instant issuedAt = jwt.getIssuedAt();
			if (issuedAt == null || issuedAt.isAfter(Instant.now(clock).plus(skew))) {
				return failure("The iat claim must be present and not in the future");
			}
			return OAuth2TokenValidatorResult.success();
		};
	}

	private static OAuth2TokenValidatorResult failure(String description) {
		return OAuth2TokenValidatorResult
			.failure(new OAuth2Error(OAuth2ErrorCodes.INVALID_TOKEN, description, INVALID_TOKEN_URI));
	}

}