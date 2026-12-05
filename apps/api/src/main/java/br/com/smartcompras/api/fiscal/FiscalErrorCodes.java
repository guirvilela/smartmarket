package br.com.smartcompras.api.fiscal;

/** Stable {@code code} values returned in problem documents by the fiscal module. */
public final class FiscalErrorCodes {

	public static final String ACCESS_KEY_FORMAT = "ACCESS_KEY_FORMAT";

	public static final String ACCESS_KEY_UF = "ACCESS_KEY_UF";

	public static final String ACCESS_KEY_MONTH = "ACCESS_KEY_MONTH";

	public static final String ACCESS_KEY_MODEL = "ACCESS_KEY_MODEL";

	public static final String ACCESS_KEY_CHECK_DIGIT = "ACCESS_KEY_CHECK_DIGIT";

	public static final String QR_CODE_EMPTY = "QR_CODE_EMPTY";

	public static final String QR_CODE_NOT_NFCE = "QR_CODE_NOT_NFCE";

	public static final String QR_CODE_VERSION_UNSUPPORTED = "QR_CODE_VERSION_UNSUPPORTED";

	public static final String QR_CODE_LAYOUT = "QR_CODE_LAYOUT";

	public static final String QR_CODE_ENVIRONMENT = "QR_CODE_ENVIRONMENT";

	public static final String QR_CODE_FIELD = "QR_CODE_FIELD";

	public static final String XML_INVALID = "FISCAL_XML_INVALID";

	public static final String XML_FIELD_INVALID = "FISCAL_XML_FIELD_INVALID";

	public static final String XML_ACCESS_KEY_INVALID = "FISCAL_XML_ACCESS_KEY_INVALID";

	private FiscalErrorCodes() {
	}

}
