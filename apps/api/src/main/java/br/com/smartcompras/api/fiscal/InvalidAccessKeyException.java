package br.com.smartcompras.api.fiscal;

import br.com.smartcompras.api.shared.error.InvalidInputException;

public class InvalidAccessKeyException extends InvalidInputException {

	public InvalidAccessKeyException(String code, String detail) {
		super(code, detail);
	}

}
