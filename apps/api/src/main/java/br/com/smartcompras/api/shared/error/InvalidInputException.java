package br.com.smartcompras.api.shared.error;

import org.springframework.http.HttpStatus;

/** Client sent data that is well-formed HTTP but semantically invalid (400). */
public class InvalidInputException extends ApiException {

	public InvalidInputException(String code, String detail) {
		super(HttpStatus.BAD_REQUEST, code, detail);
	}

	public InvalidInputException(String code, String detail, Throwable cause) {
		super(HttpStatus.BAD_REQUEST, code, detail, cause);
	}

}
