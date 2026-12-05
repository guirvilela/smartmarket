package br.com.smartcompras.api.fiscal;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class NfceXmlParserTest {

	private static final String KEY = AccessKeyTest.REAL_KEY;

	private final NfceXmlParser parser = new NfceXmlParser();

	@Test
	void parsesAuthorizedNfceXmlWithNamespaceAndItems() {
		NfceXmlDocument document = this.parser.parse(xml("<nfeProc xmlns=\"http://www.portalfiscal.inf.br/nfe\"><NFe>"
				+ "<infNFe Id=\"NFe" + KEY + "\"><det nItem=\"1\"><prod><cProd>123</cProd>"
				+ "<cEAN>7891234567895</cEAN><xProd>Leite integral</xProd><qCom>2.0000</qCom>"
				+ "<uCom>UN</uCom><vProd>9.98</vProd></prod></det><total><ICMSTot><vNF>9.98</vNF>"
				+ "</ICMSTot></total></infNFe></NFe><protNFe><infProt><chNFe>" + KEY
				+ "</chNFe></infProt></protNFe></nfeProc>"));

		assertThat(document.accessKey().value()).isEqualTo(KEY);
		assertThat(document.totalAmount()).isEqualByComparingTo("9.98");
		assertThat(document.items()).singleElement().satisfies(item -> {
			assertThat(item.productCode()).isEqualTo("123");
			assertThat(item.gtin()).isEqualTo("7891234567895");
			assertThat(item.description()).isEqualTo("Leite integral");
			assertThat(item.quantity()).isEqualByComparingTo("2.0000");
			assertThat(item.unit()).isEqualTo("UN");
			assertThat(item.totalAmount()).isEqualByComparingTo("9.98");
		});
	}

	@Test
	void normalizesSemGtinAndAcceptsBareNfeElement() {
		NfceXmlDocument document = this.parser.parse(xml("<NFe><infNFe Id=\"NFe" + KEY
				+ "\"><det><prod><cProd>7</cProd><cEAN>SEM GTIN</cEAN><xProd>Café</xProd>"
				+ "<qCom>1</qCom><uCom>KG</uCom><vProd>18.50</vProd></prod></det><total><ICMSTot>"
				+ "<vNF>18.50</vNF></ICMSTot></total></infNFe></NFe>"));

		assertThat(document.items().getFirst().gtin()).isNull();
		assertThat(document.items().getFirst().totalAmount()).isEqualByComparingTo(new BigDecimal("18.50"));
	}

	@Test
	void rejectsDtdAndExternalEntities() {
		String xml = "<!DOCTYPE foo [<!ENTITY xxe SYSTEM \"file:///etc/passwd\">]>"
				+ "<NFe><infNFe Id=\"NFe" + KEY + "\">&xxe;</infNFe></NFe>";

		assertInvalid(xml, FiscalErrorCodes.XML_INVALID);
	}

	@Test
	void rejectsProtocolKeyMismatch() {
		String otherKey = "31261221414958002061650050005379711951134301";
		assertInvalid(xml("<nfeProc><NFe><infNFe Id=\"NFe" + KEY + "\"><det><prod>"
				+ "<cProd>1</cProd><xProd>Item</xProd><qCom>1</qCom><uCom>UN</uCom><vProd>1</vProd>"
				+ "</prod></det><total><ICMSTot><vNF>1</vNF></ICMSTot></total></infNFe></NFe>"
				+ "<protNFe><infProt><chNFe>" + otherKey + "</chNFe></infProt></protNFe></nfeProc>"),
				FiscalErrorCodes.XML_ACCESS_KEY_INVALID);
	}

	@Test
	void rejectsNfeKeyAndInvalidRequiredFields() {
		String nfeKey = "35161221414958002061550050005379711951134306";
		assertInvalid(xml("<NFe><infNFe Id=\"NFe" + nfeKey + "\"><det><prod>"
				+ "<cProd>1</cProd><xProd>Item</xProd><qCom>1</qCom><uCom>UN</uCom><vProd>1</vProd>"
				+ "</prod></det><total><ICMSTot><vNF>1</vNF></ICMSTot></total></infNFe></NFe>"),
				FiscalErrorCodes.XML_ACCESS_KEY_INVALID);
		assertInvalid("<not-xml", FiscalErrorCodes.XML_INVALID);
		assertInvalid("<NFe/>", FiscalErrorCodes.XML_INVALID);
	}

	private void assertInvalid(String xml, String expectedCode) {
		assertThatThrownBy(() -> this.parser.parse(xml)).isInstanceOf(InvalidFiscalDocumentException.class)
			.extracting("code")
			.isEqualTo(expectedCode);
	}

	private static String xml(String content) {
		return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>" + content;
	}

}