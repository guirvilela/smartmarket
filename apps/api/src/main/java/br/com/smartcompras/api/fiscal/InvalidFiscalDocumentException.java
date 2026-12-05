package br.com.smartcompras.api.fiscal;

import br.com.smartcompras.api.shared.error.InvalidInputException;

public class InvalidFiscalDocumentException extends InvalidInputException {

	public InvalidFiscalDocumentException(String code, String detail) {
		super(code, detail);
	}

}