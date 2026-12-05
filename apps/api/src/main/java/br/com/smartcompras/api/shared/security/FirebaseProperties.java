package br.com.smartcompras.api.shared.security;

import java.time.Duration;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

/**
 * Settings used to validate Firebase Authentication ID tokens.
 *
 * @param projectId Firebase project id; it is both the token audience and the last segment of the issuer
 * @param jwkSetUri endpoint publishing the public keys that sign Firebase ID tokens
 * @param clockSkew tolerance applied to time-based claims (exp, iat, auth_time)
 */
@Validated
@ConfigurationProperties("smartcompras.security.firebase")
public record FirebaseProperties(
		@NotBlank @Pattern(regexp = "[a-z0-9-]{1,64}") String projectId,
		@NotBlank String jwkSetUri,
		@NotNull @DefaultValue("PT60S") Duration clockSkew) {

	static final String ISSUER_PREFIX = "https://securetoken.google.com/";

	public String issuer() {
		return ISSUER_PREFIX + projectId;
	}

}
