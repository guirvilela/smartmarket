package br.com.smartcompras.api.shared.web;

import java.net.URI;
import java.util.Map;

import br.com.smartcompras.api.shared.error.ApiException;
import jakarta.servlet.http.HttpServletRequest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Renders every API error as an RFC 9457 problem document. Clients get a stable shape with the request id
 * to quote to support; stack traces, exception messages and internal details never leave the server.
 */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

	static final String REQUEST_ID_PROPERTY = "requestId";

	static final String CODE_PROPERTY = "code";

	static final String ERRORS_PROPERTY = "errors";

	static final String VALIDATION_CODE = "VALIDATION_FAILED";

	static final String VALIDATION_DETAIL = "Alguns campos estão inválidos. Verifique os dados e tente de novo.";

	static final String UNREADABLE_BODY_CODE = "MALFORMED_REQUEST";

	static final String UNREADABLE_BODY_DETAIL = "Não foi possível ler o conteúdo enviado.";

	static final String UNAUTHORIZED_DETAIL = "Autenticação necessária: envie um token de acesso válido.";

	static final String FORBIDDEN_DETAIL = "Acesso negado.";

	static final String INTERNAL_ERROR_DETAIL = "Erro interno. Informe o identificador da requisição ao suporte.";

	private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

	@ExceptionHandler(ApiException.class)
	ResponseEntity<ProblemDetail> handleApiException(ApiException ex, HttpServletRequest request) {
		log.debug("Request rejected for {} {}: {} ({})", request.getMethod(), request.getRequestURI(), ex.getCode(),
				ex.getStatus().value());
		ProblemDetail problemDetail = ProblemDetail.forStatusAndDetail(ex.getStatus(), ex.getDetail());
		problemDetail.setProperty(CODE_PROPERTY, ex.getCode());
		enrich(problemDetail, request);
		return ResponseEntity.status(ex.getStatus()).body(problemDetail);
	}

	@Override
	protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex, HttpHeaders headers,
			HttpStatusCode status, WebRequest request) {
		ProblemDetail problemDetail = ex.updateAndGetBody(getMessageSource(), LocaleContextHolder.getLocale());
		problemDetail.setDetail(VALIDATION_DETAIL);
		problemDetail.setProperty(CODE_PROPERTY, VALIDATION_CODE);
		problemDetail.setProperty(ERRORS_PROPERTY, ex.getBindingResult()
			.getFieldErrors()
			.stream()
			.map((error) -> Map.of("field", error.getField(), "message", String.valueOf(error.getDefaultMessage())))
			.toList());
		return handleExceptionInternal(ex, problemDetail, headers, status, request);
	}

	@Override
	protected ResponseEntity<Object> handleHttpMessageNotReadable(HttpMessageNotReadableException ex, HttpHeaders headers,
			HttpStatusCode status, WebRequest request) {
		ProblemDetail problemDetail = ProblemDetail.forStatusAndDetail(status, UNREADABLE_BODY_DETAIL);
		problemDetail.setProperty(CODE_PROPERTY, UNREADABLE_BODY_CODE);
		return handleExceptionInternal(ex, problemDetail, headers, status, request);
	}

	@ExceptionHandler(AuthenticationException.class)
	ResponseEntity<ProblemDetail> handleAuthentication(AuthenticationException ex, HttpServletRequest request) {
		HttpHeaders headers = new HttpHeaders();
		headers.set(HttpHeaders.WWW_AUTHENTICATE, bearerChallenge(ex));
		log.debug("Authentication failed for {} {}: {}", request.getMethod(), request.getRequestURI(),
				ex.getClass().getSimpleName());
		return problem(HttpStatus.UNAUTHORIZED, UNAUTHORIZED_DETAIL, headers, request);
	}

	@ExceptionHandler(AccessDeniedException.class)
	ResponseEntity<ProblemDetail> handleAccessDenied(AccessDeniedException ex, HttpServletRequest request) {
		log.debug("Access denied for {} {}", request.getMethod(), request.getRequestURI());
		return problem(HttpStatus.FORBIDDEN, FORBIDDEN_DETAIL, new HttpHeaders(), request);
	}

	@ExceptionHandler(Exception.class)
	ResponseEntity<ProblemDetail> handleUnexpected(Exception ex, HttpServletRequest request) {
		log.error("Unhandled exception for {} {} (requestId={})", request.getMethod(), request.getRequestURI(),
				RequestIdFilter.current(request), ex);
		return problem(HttpStatus.INTERNAL_SERVER_ERROR, INTERNAL_ERROR_DETAIL, new HttpHeaders(), request);
	}

	@Override
	protected ResponseEntity<Object> createResponseEntity(Object body, HttpHeaders headers, HttpStatusCode statusCode,
			WebRequest request) {
		if (body instanceof ProblemDetail problemDetail && request instanceof ServletWebRequest servletWebRequest) {
			enrich(problemDetail, servletWebRequest.getRequest());
		}
		return super.createResponseEntity(body, headers, statusCode, request);
	}

	private ResponseEntity<ProblemDetail> problem(HttpStatus status, String detail, HttpHeaders headers,
			HttpServletRequest request) {
		ProblemDetail problemDetail = ProblemDetail.forStatusAndDetail(status, detail);
		enrich(problemDetail, request);
		return ResponseEntity.status(status).headers(headers).body(problemDetail);
	}

	private static void enrich(ProblemDetail problemDetail, HttpServletRequest request) {
		if (problemDetail.getInstance() == null) {
			problemDetail.setInstance(URI.create(request.getRequestURI()));
		}
		String requestId = RequestIdFilter.current(request);
		if (requestId != null) {
			problemDetail.setProperty(REQUEST_ID_PROPERTY, requestId);
		}
	}

	private static String bearerChallenge(AuthenticationException ex) {
		if (ex instanceof OAuth2AuthenticationException oauth2Exception) {
			String errorCode = oauth2Exception.getError().getErrorCode();
			if (OAuth2ErrorCodes.INVALID_TOKEN.equals(errorCode)
					|| OAuth2ErrorCodes.INSUFFICIENT_SCOPE.equals(errorCode)) {
				return "Bearer error=\"" + errorCode + "\"";
			}
		}
		return "Bearer";
	}

}
