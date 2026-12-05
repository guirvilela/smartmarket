package br.com.smartcompras.api.shared.security;

import java.io.IOException;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerExceptionResolver;

/**
 * Routes authentication and authorization failures raised inside the security filter chain to the MVC
 * exception handling, so that 401/403 responses share the RFC 9457 problem format and request-id
 * enrichment of every other API error.
 */
@Component
class ProblemDetailsSecurityErrorHandler implements AuthenticationEntryPoint, AccessDeniedHandler {

	private final HandlerExceptionResolver exceptionResolver;

	ProblemDetailsSecurityErrorHandler(@Qualifier("handlerExceptionResolver") HandlerExceptionResolver exceptionResolver) {
		this.exceptionResolver = exceptionResolver;
	}

	@Override
	public void commence(HttpServletRequest request, HttpServletResponse response,
			AuthenticationException authException) throws IOException {
		resolve(request, response, authException, HttpStatus.UNAUTHORIZED);
	}

	@Override
	public void handle(HttpServletRequest request, HttpServletResponse response,
			AccessDeniedException accessDeniedException) throws IOException {
		resolve(request, response, accessDeniedException, HttpStatus.FORBIDDEN);
	}

	private void resolve(HttpServletRequest request, HttpServletResponse response, Exception exception,
			HttpStatus fallback) throws IOException {
		if (this.exceptionResolver.resolveException(request, response, null, exception) == null
				&& !response.isCommitted()) {
			response.sendError(fallback.value());
		}
	}

}
