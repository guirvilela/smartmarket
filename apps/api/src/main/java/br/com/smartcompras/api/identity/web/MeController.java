package br.com.smartcompras.api.identity.web;

import java.util.Map;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Identity probe: returns what the API knows about the caller from the validated Supabase access token. The
 * mobile app uses it right after sign-in to confirm the token is accepted by the backend.
 */
@RestController
@RequestMapping(path = "/api/v1/me", produces = MediaType.APPLICATION_JSON_VALUE)
@Tag(name = "Identity")
class MeController {

	static final String EMAIL_CLAIM = "email";

	static final String EMAIL_VERIFIED_CLAIM = "email_verified";

	@GetMapping
	@Operation(summary = "Dados do usuário autenticado", description = "Extraídos do token Supabase validado.")
	MeResponse me(@AuthenticationPrincipal Jwt jwt) {
		Boolean emailVerified = jwt.getClaimAsBoolean(EMAIL_VERIFIED_CLAIM);
		return new MeResponse(jwt.getSubject(), jwt.getClaimAsString(EMAIL_CLAIM), Boolean.TRUE.equals(emailVerified),
				null);
	}

}
