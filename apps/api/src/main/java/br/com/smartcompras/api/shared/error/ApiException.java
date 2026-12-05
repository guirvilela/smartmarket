package br.com.smartcompras.api.shared.error;

import org.springframework.http.HttpStatus;

/**
 * Base class for errors that are reported to the client as an RFC 9457 problem. {@code detail} is written
 * in pt-BR for display in the app; {@code code} is a stable machine-readable identifier the app can branch on.
 */
public class ApiException extends RuntimeException {

	private final HttpStatus status;

	private final String code;

	public ApiException(HttpStatus status, String code, String detail) {
		this(status, code, detail, null);
	}

	public ApiException(HttpStatus status, String code, String detail, Throwable cause) {
		super(detail, cause);
		this.status = status;
		this.code = code;
	}

	public HttpStatus getStatus() {
		return this.status;
	}

	public String getCode() {
		return this.code;
	}

	/** User-facing explanation in pt-BR. */
	public String getDetail() {
		return getMessage();
	}

}
