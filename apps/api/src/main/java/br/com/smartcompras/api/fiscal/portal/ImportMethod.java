package br.com.smartcompras.api.fiscal.portal;

/** Ways the app can turn a scanned NFC-e into a purchase, in order of convenience for the user. */
public enum ImportMethod {

	/**
	 * The app opens the UF consultation portal in a WebView, the user completes any human verification
	 * (never bypassed by the app) and the resulting HTML is sent to the API for parsing.
	 */
	ASSISTED_WEBVIEW,

	/** The user provides the NFC-e XML (downloaded from the portal or received from the store). */
	XML_UPLOAD,

	/** The user types products and quantities; prices are not recorded. */
	MANUAL

}
