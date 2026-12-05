package br.com.smartcompras.api.fiscal;

import java.util.Optional;

/** Value of tpAmb in the QR Code: 1 = production, 2 = homologation (test documents, no fiscal value). */
public enum FiscalEnvironment {

	PRODUCTION("1"), HOMOLOGATION("2");

	private final String code;

	FiscalEnvironment(String code) {
		this.code = code;
	}

	public String code() {
		return this.code;
	}

	public static Optional<FiscalEnvironment> fromCode(String code) {
		for (FiscalEnvironment environment : values()) {
			if (environment.code.equals(code)) {
				return Optional.of(environment);
			}
		}
		return Optional.empty();
	}

}
