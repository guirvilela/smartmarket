package br.com.smartcompras.api.fiscal;

import java.math.BigDecimal;

import org.jspecify.annotations.Nullable;

/**
 * Content of a DANFE NFC-e QR Code after parsing. {@code payload} is the raw value of the {@code p}
 * parameter (fields separated by {@code |}) and is what gets forwarded to the UF consultation portal.
 *
 * @param accessKey the 44-digit access key (first field)
 * @param version QR Code layout version, 2 or 3
 * @param environment production or homologation (tpAmb)
 * @param emissionMode online or offline contingency, inferred from the number of fields
 * @param sourceHost lower-case host of the URL printed in the QR Code, or {@code null} when the content had no URL
 * @param payload the {@code p} parameter exactly as encoded in the QR Code
 * @param contingency extra fields present only on offline contingency documents
 */
public record NfceQrCode(AccessKey accessKey, int version, FiscalEnvironment environment, EmissionMode emissionMode,
		@Nullable String sourceHost, String payload, @Nullable Contingency contingency) {

	/**
	 * Offline contingency fields. Version 2 carries the document digest and the CSC id/hash; version 3 carries
	 * the recipient identification and an RSA-SHA1 signature instead.
	 */
	public record Contingency(int emissionDay, BigDecimal totalAmount, @Nullable String digestValueHex,
			@Nullable String cscId, @Nullable String hash, @Nullable RecipientIdType recipientIdType,
			@Nullable String recipientId, @Nullable String signature) {
	}

	public enum RecipientIdType {

		CNPJ("1"), CPF("2"), FOREIGN("3");

		private final String code;

		RecipientIdType(String code) {
			this.code = code;
		}

		public String code() {
			return this.code;
		}

		static @Nullable RecipientIdType fromCode(String code) {
			for (RecipientIdType type : values()) {
				if (type.code.equals(code)) {
					return type;
				}
			}
			return null;
		}

	}

}
