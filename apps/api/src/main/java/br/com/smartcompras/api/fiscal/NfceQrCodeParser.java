package br.com.smartcompras.api.fiscal;

import java.math.BigDecimal;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Pattern;

import br.com.smartcompras.api.fiscal.NfceQrCode.Contingency;
import br.com.smartcompras.api.fiscal.NfceQrCode.RecipientIdType;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

/**
 * Parses the text of a DANFE NFC-e QR Code (Manual de Especificações Técnicas do DANFE NFC-e e QR Code,
 * versão 6.0, layouts 2.00 and 3.00):
 *
 * <pre>
 * online  v2: chNFe|2|tpAmb|cIdToken|cHashQRCode
 * offline v2: chNFe|2|tpAmb|diaEmi|vNF|digVal(hex)|cIdToken|cHashQRCode
 * online  v3: chNFe|3|tpAmb
 * offline v3: chNFe|3|tpAmb|diaEmi|vNF|tpIdDest|idDest|assinatura
 * </pre>
 *
 * The content is normally a URL whose {@code p} query parameter carries the fields; the bare payload is
 * also accepted. Layout 1.00 (query parameters such as {@code chNFe=...&nVersao=100}) was retired by the
 * SEFAZ and is rejected with a dedicated code.
 */
@Component
public class NfceQrCodeParser {

	static final int MAX_CONTENT_LENGTH = 1024;

	private static final String PARAMETER = "p";

	private static final Pattern FIELD_SEPARATOR = Pattern.compile("\\|");

	private static final Pattern EMISSION_DAY = Pattern.compile("\\d{2}");

	private static final Pattern TOTAL_AMOUNT = Pattern.compile("\\d{1,13}(\\.\\d{1,2})?");

	private static final Pattern DIGEST_VALUE_HEX = Pattern.compile("[0-9A-Fa-f]{56}");

	private static final Pattern CSC_ID = Pattern.compile("\\d{1,6}");

	private static final Pattern HASH = Pattern.compile("[0-9A-Fa-f]{40}");

	private static final Pattern RECIPIENT_ID = Pattern.compile("[0-9A-Za-z]{3,14}");

	private static final Pattern SIGNATURE = Pattern.compile("[A-Za-z0-9+/=]{20,}");

	public NfceQrCode parse(@Nullable String content) {
		if (content == null || content.isBlank()) {
			throw new InvalidQrCodeException(FiscalErrorCodes.QR_CODE_EMPTY, "O QR Code está vazio.");
		}
		String trimmed = content.strip();
		if (trimmed.length() > MAX_CONTENT_LENGTH) {
			throw new InvalidQrCodeException(FiscalErrorCodes.QR_CODE_LAYOUT,
					"O conteúdo do QR Code é maior do que o esperado para uma NFC-e.");
		}
		String host = null;
		String payload;
		int queryStart = trimmed.indexOf('?');
		if (queryStart >= 0) {
			host = extractHost(trimmed.substring(0, queryStart));
			payload = extractPayload(trimmed.substring(queryStart + 1));
		}
		else {
			payload = trimmed;
		}
		String[] fields = FIELD_SEPARATOR.split(payload, -1);
		if (fields.length < 3) {
			throw new InvalidQrCodeException(FiscalErrorCodes.QR_CODE_LAYOUT,
					"Este QR Code não parece ser de uma NFC-e.");
		}
		AccessKey accessKey = AccessKey.parse(fields[0]);
		if (!accessKey.isNfce()) {
			throw new InvalidQrCodeException(FiscalErrorCodes.QR_CODE_NOT_NFCE,
					"O documento não é uma NFC-e (cupom fiscal eletrônico). Só notas de consumidor são aceitas.");
		}
		int version = parseVersion(fields[1]);
		FiscalEnvironment environment = FiscalEnvironment.fromCode(fields[2])
			.orElseThrow(() -> new InvalidQrCodeException(FiscalErrorCodes.QR_CODE_ENVIRONMENT,
					"O QR Code tem um identificador de ambiente inválido."));
		return switch (version) {
			case 2 -> parseVersion2(accessKey, environment, host, payload, fields);
			case 3 -> parseVersion3(accessKey, environment, host, payload, fields);
			default -> throw unsupportedVersion();
		};
	}

	private static NfceQrCode parseVersion2(AccessKey accessKey, FiscalEnvironment environment, @Nullable String host,
			String payload, String[] fields) {
		if (fields.length == 5) {
			requireMatch(fields[3], CSC_ID, "identificador do CSC");
			requireMatch(fields[4], HASH, "código hash");
			return new NfceQrCode(accessKey, 2, environment, EmissionMode.ONLINE, host, payload, null);
		}
		if (fields.length == 8) {
			Contingency contingency = new Contingency(parseEmissionDay(fields[3]), parseTotalAmount(fields[4]),
					requireMatch(fields[5], DIGEST_VALUE_HEX, "digest value"), requireMatch(fields[6], CSC_ID, "identificador do CSC"),
					requireMatch(fields[7], HASH, "código hash"), null, null, null);
			return new NfceQrCode(accessKey, 2, environment, EmissionMode.OFFLINE_CONTINGENCY, host, payload, contingency);
		}
		throw unexpectedFieldCount(2, fields.length);
	}

	private static NfceQrCode parseVersion3(AccessKey accessKey, FiscalEnvironment environment, @Nullable String host,
			String payload, String[] fields) {
		if (fields.length == 3) {
			return new NfceQrCode(accessKey, 3, environment, EmissionMode.ONLINE, host, payload, null);
		}
		if (fields.length == 8) {
			RecipientIdType recipientIdType = null;
			String recipientId = null;
			if (!fields[5].isEmpty()) {
				recipientIdType = RecipientIdType.fromCode(fields[5]);
				if (recipientIdType == null) {
					throw contingencyField("tipo de identificação do destinatário");
				}
			}
			if (!fields[6].isEmpty()) {
				recipientId = requireMatch(fields[6], RECIPIENT_ID, "identificação do destinatário");
			}
			Contingency contingency = new Contingency(parseEmissionDay(fields[3]), parseTotalAmount(fields[4]), null, null,
					null, recipientIdType, recipientId, requireMatch(fields[7], SIGNATURE, "assinatura"));
			return new NfceQrCode(accessKey, 3, environment, EmissionMode.OFFLINE_CONTINGENCY, host, payload, contingency);
		}
		throw unexpectedFieldCount(3, fields.length);
	}

	private static int parseVersion(String field) {
		if (!"2".equals(field) && !"3".equals(field)) {
			throw unsupportedVersion();
		}
		return Integer.parseInt(field);
	}

	private static int parseEmissionDay(String field) {
		if (!EMISSION_DAY.matcher(field).matches()) {
			throw contingencyField("dia de emissão");
		}
		int day = Integer.parseInt(field);
		if (day < 1 || day > 31) {
			throw contingencyField("dia de emissão");
		}
		return day;
	}

	private static BigDecimal parseTotalAmount(String field) {
		if (!TOTAL_AMOUNT.matcher(field).matches()) {
			throw contingencyField("valor total");
		}
		return new BigDecimal(field);
	}

	private static String requireMatch(String field, Pattern pattern, String description) {
		if (!pattern.matcher(field).matches()) {
			throw contingencyField(description);
		}
		return field;
	}

	private static @Nullable String extractHost(String urlPrefix) {
		String lower = urlPrefix.toLowerCase(Locale.ROOT);
		int schemeEnd = lower.indexOf("://");
		if (schemeEnd < 0) {
			return null;
		}
		String authorityAndPath = lower.substring(schemeEnd + 3);
		int pathStart = authorityAndPath.indexOf('/');
		String authority = (pathStart >= 0) ? authorityAndPath.substring(0, pathStart) : authorityAndPath;
		int userInfo = authority.lastIndexOf('@');
		if (userInfo >= 0) {
			authority = authority.substring(userInfo + 1);
		}
		int port = authority.indexOf(':');
		String host = (port >= 0) ? authority.substring(0, port) : authority;
		return host.isEmpty() ? null : host;
	}

	private static String extractPayload(String query) {
		boolean legacyLayout = false;
		for (String pair : query.split("&")) {
			int equals = pair.indexOf('=');
			String key = (equals >= 0) ? pair.substring(0, equals) : pair;
			if (PARAMETER.equalsIgnoreCase(key) && equals >= 0) {
				// Portals print "|" either raw or as %7C. A literal "+" is Base64 data (v3 signature), not a space.
				return URLDecoder.decode(pair.substring(equals + 1).replace("+", "%2B"), StandardCharsets.UTF_8);
			}
			if ("chNFe".equalsIgnoreCase(key) || "nVersao".equalsIgnoreCase(key)) {
				legacyLayout = true;
			}
		}
		if (legacyLayout) {
			throw new InvalidQrCodeException(FiscalErrorCodes.QR_CODE_VERSION_UNSUPPORTED,
					"Este QR Code usa um leiaute antigo (versão 1), que não é mais aceito pela SEFAZ.");
		}
		throw new InvalidQrCodeException(FiscalErrorCodes.QR_CODE_LAYOUT, "Este QR Code não parece ser de uma NFC-e.");
	}

	private static InvalidQrCodeException unsupportedVersion() {
		return new InvalidQrCodeException(FiscalErrorCodes.QR_CODE_VERSION_UNSUPPORTED,
				"A versão deste QR Code não é reconhecida. Só as versões 2 e 3 são aceitas.");
	}

	private static InvalidQrCodeException unexpectedFieldCount(int version, int count) {
		return new InvalidQrCodeException(FiscalErrorCodes.QR_CODE_LAYOUT,
				"O QR Code (versão " + version + ") tem " + count + " campos, o que não corresponde a nenhum leiaute conhecido.");
	}

	private static InvalidQrCodeException contingencyField(String description) {
		return new InvalidQrCodeException(FiscalErrorCodes.QR_CODE_FIELD,
				"O campo \"" + description + "\" do QR Code está em um formato inválido.");
	}

}
