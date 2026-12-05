package br.com.smartcompras.api.fiscal;

import java.math.BigDecimal;
import java.util.List;

import org.jspecify.annotations.Nullable;

/** Parsed NFC-e data needed for catalog matching and price history. */
public record NfceXmlDocument(AccessKey accessKey, BigDecimal totalAmount, List<Item> items) {

	public NfceXmlDocument {
		items = List.copyOf(items);
	}

	public record Item(String productCode, @Nullable String gtin, String description, BigDecimal quantity, String unit,
			BigDecimal totalAmount) {
	}

}