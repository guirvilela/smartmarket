package br.com.smartcompras.api.shared.security;

import java.time.Duration;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.web.client.RestTemplate;

/**
 * Builds the {@link JwtDecoder} that verifies Supabase Auth access tokens against the project's JWKS.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(SupabaseProperties.class)
class FirebaseJwtDecoderConfiguration {

	private static final Duration JWKS_TIMEOUT = Duration.ofSeconds(5);

	@Bean
	JwtDecoder supabaseJwtDecoder(SupabaseProperties properties) {
		SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
		requestFactory.setConnectTimeout(JWKS_TIMEOUT);
		requestFactory.setReadTimeout(JWKS_TIMEOUT);
		NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(properties.jwkSetUri())
			.jwsAlgorithm(SignatureAlgorithm.RS256)
			.restOperations(new RestTemplate(requestFactory))
			.build();
		decoder.setJwtValidator(SupabaseTokenValidators.create(properties));
		return decoder;
	}

}
