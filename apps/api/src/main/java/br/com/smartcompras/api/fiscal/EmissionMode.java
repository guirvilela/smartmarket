package br.com.smartcompras.api.fiscal;

/** How the NFC-e was issued, which determines the QR Code layout. */
public enum EmissionMode {

	/** Authorized online by the SEFAZ before printing. */
	ONLINE,

	/** Issued offline (tpEmis 9); the QR Code carries extra fields so the SEFAZ can validate it later. */
	OFFLINE_CONTINGENCY

}
