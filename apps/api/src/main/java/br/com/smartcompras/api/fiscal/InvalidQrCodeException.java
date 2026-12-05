package br.com.smartcompras.api.fiscal;

import br.com.smartcompras.api.shared.error.InvalidInputException;

public class InvalidQrCodeException extends InvalidInputException {

	public InvalidQrCodeException(String code, String detail) {
		super(code, detail);
	}

}
