package br.com.smartcompras.api.shared.security;

import java.time.Duration;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties("smartcompras.security.supabase")
public record SupabaseProperties(
		@NotBlank String projectUrl,
		@NotBlank String jwkSetUri,
		@NotBlank @DefaultValue("authenticated") String audience,
		@NotNull @DefaultValue("PT60S") Duration clockSkew) {

	public String issuer() {
		return projectUrl.replaceAll("/+\\z", "") + "/auth/v1";
	}

}