package br.com.smartcompras.api.fiscal;

import java.time.YearMonth;
import java.util.regex.Pattern;

/**
 * The 44-digit access key (chave de acesso) of an electronic fiscal document, as defined by the NF-e layout:
 *
 * <pre>
 * cUF(2) AAMM(4) CNPJ/CPF(14) mod(2) serie(3) nNF(9) tpEmis(1) cNF(8) cDV(1)
 * </pre>
 *
 * Instances are always valid: the constructor enforces length, digits, a known UF, a real month, a known
 * model and the modulo 11 check digit.
 */
public record AccessKey(String value) {

	public static final int LENGTH = 44;

	public static final String MODEL_NFE = "55";

	public static final String MODEL_NFCE = "65";

	/** Emission type used for NFC-e offline contingency (tpEmis = 9). */
	public static final int EMISSION_OFFLINE_CONTINGENCY = 9;

	private static final Pattern DIGITS = Pattern.compile("\\d{44}");

	private static final Pattern SEPARATORS = Pattern.compile("[\\s.\\-]");

	private static final int FIRST_YEAR = 2000;

	public AccessKey {
		if (value == null || !DIGITS.matcher(value).matches()) {
			throw new InvalidAccessKeyException(FiscalErrorCodes.ACCESS_KEY_FORMAT,
					"A chave de acesso deve ter 44 dígitos numéricos.");
		}
		int ufCode = Integer.parseInt(value.substring(0, 2));
		if (Uf.fromIbgeCode(ufCode).isEmpty()) {
			throw new InvalidAccessKeyException(FiscalErrorCodes.ACCESS_KEY_UF,
					"A chave de acesso não começa com um código de UF válido.");
		}
		int month = Integer.parseInt(value.substring(4, 6));
		if (month < 1 || month > 12) {
			throw new InvalidAccessKeyException(FiscalErrorCodes.ACCESS_KEY_MONTH,
					"A chave de acesso tem um mês de emissão inválido.");
		}
		String model = value.substring(20, 22);
		if (!MODEL_NFCE.equals(model) && !MODEL_NFE.equals(model)) {
			throw new InvalidAccessKeyException(FiscalErrorCodes.ACCESS_KEY_MODEL,
					"A chave de acesso não é de uma NF-e nem de uma NFC-e.");
		}
		int expected = checkDigitFor(value.substring(0, LENGTH - 1));
		if (expected != Character.digit(value.charAt(LENGTH - 1), 10)) {
			throw new InvalidAccessKeyException(FiscalErrorCodes.ACCESS_KEY_CHECK_DIGIT,
					"A chave de acesso tem um dígito verificador inválido. Confira os 44 dígitos.");
		}
	}

	/** Parses user or scanner input, ignoring spaces, dots and dashes used in formatted keys. */
	public static AccessKey parse(String raw) {
		if (raw == null) {
			throw new InvalidAccessKeyException(FiscalErrorCodes.ACCESS_KEY_FORMAT,
					"A chave de acesso deve ter 44 dígitos numéricos.");
		}
		return new AccessKey(SEPARATORS.matcher(raw).replaceAll(""));
	}

	/**
	 * Modulo 11 check digit over the first 43 digits, with weights 2..9 cycling from the rightmost digit.
	 * Remainders 0 and 1 map to 0.
	 */
	public static int checkDigitFor(String first43Digits) {
		if (first43Digits == null || first43Digits.length() != LENGTH - 1) {
			throw new IllegalArgumentException("Expected 43 digits");
		}
		int sum = 0;
		int weight = 2;
		for (int i = first43Digits.length() - 1; i >= 0; i--) {
			int digit = Character.digit(first43Digits.charAt(i), 10);
			if (digit < 0) {
				throw new IllegalArgumentException("Expected digits only");
			}
			sum += digit * weight;
			weight = (weight == 9) ? 2 : weight + 1;
		}
		int remainder = sum % 11;
		return (remainder < 2) ? 0 : 11 - remainder;
	}

	public Uf uf() {
		return Uf.fromIbgeCode(Integer.parseInt(this.value.substring(0, 2))).orElseThrow();
	}

	public YearMonth issuedIn() {
		int year = FIRST_YEAR + Integer.parseInt(this.value.substring(2, 4));
		int month = Integer.parseInt(this.value.substring(4, 6));
		return YearMonth.of(year, month);
	}

	/** Issuer CNPJ (or CPF left-padded with zeros, for rural producers), 14 digits. */
	public String issuerDocument() {
		return this.value.substring(6, 20);
	}

	public String model() {
		return this.value.substring(20, 22);
	}

	public boolean isNfce() {
		return MODEL_NFCE.equals(model());
	}

	public int series() {
		return Integer.parseInt(this.value.substring(22, 25));
	}

	public long number() {
		return Long.parseLong(this.value.substring(25, 34));
	}

	public int emissionType() {
		return Character.digit(this.value.charAt(34), 10);
	}

	public String numericCode() {
		return this.value.substring(35, 43);
	}

	public int checkDigit() {
		return Character.digit(this.value.charAt(43), 10);
	}

	/** Groups of four digits separated by spaces, as printed on the DANFE. */
	public String formatted() {
		StringBuilder builder = new StringBuilder(LENGTH + 10);
		for (int i = 0; i < LENGTH; i += 4) {
			if (i > 0) {
				builder.append(' ');
			}
			builder.append(this.value, i, i + 4);
		}
		return builder.toString();
	}

	@Override
	public String toString() {
		return this.value;
	}

}
