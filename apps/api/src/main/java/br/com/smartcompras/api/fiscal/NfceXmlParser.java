package br.com.smartcompras.api.fiscal;

import java.io.StringReader;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;
import org.xml.sax.InputSource;
import org.xml.sax.helpers.DefaultHandler;

/** Parses NF-e/NFC-e XML without allowing DTDs or external entities. */
@Component
public class NfceXmlParser {

	static final int MAX_XML_LENGTH = 2 * 1024 * 1024;

	public NfceXmlDocument parse(@Nullable String xml) {
		if (xml == null || xml.isBlank() || xml.length() > MAX_XML_LENGTH) {
			throw invalidXml();
		}
		try {
			DocumentBuilderFactory factory = secureFactory();
			var builder = factory.newDocumentBuilder();
			builder.setErrorHandler(new DefaultHandler() {
				@Override
				public void error(org.xml.sax.SAXParseException exception) throws org.xml.sax.SAXException {
					throw exception;
				}

				@Override
				public void fatalError(org.xml.sax.SAXParseException exception) throws org.xml.sax.SAXException {
					throw exception;
				}
			});
			Document document = builder.parse(new InputSource(new StringReader(xml)));
			return parseDocument(document);
		}
		catch (InvalidFiscalDocumentException exception) {
			throw exception;
		}
		catch (Exception exception) {
			throw invalidXml();
		}
	}

	private static DocumentBuilderFactory secureFactory() throws Exception {
		DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
		factory.setNamespaceAware(true);
		factory.setXIncludeAware(false);
		factory.setExpandEntityReferences(false);
		factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
		factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
		factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
		factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
		factory.setFeature("http://apache.org/xml/features/nonvalidating/load-external-dtd", false);
		factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
		factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
		return factory;
	}

	private static NfceXmlDocument parseDocument(Document document) {
		Element info = firstDescendant(document.getDocumentElement(), "infNFe");
		if (info == null) {
			throw invalidXml();
		}
		AccessKey accessKey = parseAccessKey(info, document.getDocumentElement());
		if (!accessKey.isNfce()) {
			throw new InvalidFiscalDocumentException(FiscalErrorCodes.XML_ACCESS_KEY_INVALID,
					"O XML informado não corresponde a uma NFC-e.");
		}

		Element total = firstDescendant(info, "ICMSTot");
		if (total == null) {
			throw invalidXml();
		}
		BigDecimal invoiceTotal = decimal(childText(total, "vNF"), "valor total");
		List<NfceXmlDocument.Item> items = parseItems(info);
		if (items.isEmpty()) {
			throw invalidXml();
		}
		return new NfceXmlDocument(accessKey, invoiceTotal, items);
	}

	private static AccessKey parseAccessKey(Element info, Element root) {
		String infoId = info.getAttribute("Id");
		String idKey = infoId.startsWith("NFe") ? infoId.substring(3) : "";
		Element protocol = firstDescendant(root, "infProt");
		String protocolKey = (protocol == null) ? "" : childText(protocol, "chNFe");
		String rawKey = !idKey.isBlank() ? idKey : protocolKey;
		if (!idKey.isBlank() && !protocolKey.isBlank() && !idKey.equals(protocolKey)) {
			throw new InvalidFiscalDocumentException(FiscalErrorCodes.XML_ACCESS_KEY_INVALID,
					"A chave de acesso do XML não corresponde ao protocolo de autorização.");
		}
		try {
			return AccessKey.parse(rawKey);
		}
		catch (InvalidAccessKeyException exception) {
			throw new InvalidFiscalDocumentException(FiscalErrorCodes.XML_ACCESS_KEY_INVALID,
					"O XML não contém uma chave de acesso válida.");
		}
	}

	private static List<NfceXmlDocument.Item> parseItems(Element info) {
		List<NfceXmlDocument.Item> items = new ArrayList<>();
		for (Element detail : directChildren(info, "det")) {
			Element product = directChild(detail, "prod");
			if (product == null) {
				throw invalidXml();
			}
			String gtin = optionalText(product, "cEAN");
			if (gtin != null && gtin.equalsIgnoreCase("SEM GTIN")) {
				gtin = null;
			}
			BigDecimal quantity = decimal(childText(product, "qCom"), "quantidade");
			BigDecimal itemTotal = decimal(childText(product, "vProd"), "valor do item");
			if (quantity.signum() <= 0 || itemTotal.signum() < 0) {
				throw invalidField();
			}
			items.add(new NfceXmlDocument.Item(requiredText(product, "cProd"), gtin,
					requiredText(product, "xProd"), quantity, requiredText(product, "uCom"), itemTotal));
		}
		return items;
	}

	private static BigDecimal decimal(String value, String field) {
		try {
			BigDecimal number = new BigDecimal(value);
			if (number.signum() < 0) {
				throw invalidField();
			}
			return number;
		}
		catch (NumberFormatException exception) {
			throw invalidField();
		}
	}

	private static String requiredText(Element parent, String name) {
		String value = childText(parent, name);
		if (value.isBlank()) {
			throw invalidField();
		}
		return value;
	}

	private static String childText(Element parent, String name) {
		Element child = directChild(parent, name);
		if (child == null) {
			throw invalidField();
		}
		return child.getTextContent().strip();
	}

	private static @Nullable String optionalText(Element parent, String name) {
		Element child = directChild(parent, name);
		if (child == null || child.getTextContent().isBlank()) {
			return null;
		}
		return child.getTextContent().strip();
	}

	private static @Nullable Element directChild(Element parent, String name) {
		for (Node child = parent.getFirstChild(); child != null; child = child.getNextSibling()) {
			if (child instanceof Element element && name.equals(localName(element))) {
				return element;
			}
		}
		return null;
	}

	private static List<Element> directChildren(Element parent, String name) {
		List<Element> children = new ArrayList<>();
		for (Node child = parent.getFirstChild(); child != null; child = child.getNextSibling()) {
			if (child instanceof Element element && name.equals(localName(element))) {
				children.add(element);
			}
		}
		return children;
	}

	private static @Nullable Element firstDescendant(Element parent, String name) {
		NodeList descendants = parent.getElementsByTagNameNS("*", name);
		if (descendants.getLength() > 0) {
			return (Element) descendants.item(0);
		}
		NodeList all = parent.getElementsByTagName("*");
		for (int index = 0; index < all.getLength(); index++) {
			Element element = (Element) all.item(index);
			if (name.equals(localName(element))) {
				return element;
			}
		}
		return null;
	}

	private static String localName(Element element) {
		String localName = element.getLocalName();
		if (localName != null) {
			return localName;
		}
		String nodeName = element.getNodeName();
		int separator = nodeName.indexOf(':');
		return separator >= 0 ? nodeName.substring(separator + 1) : nodeName;
	}

	private static InvalidFiscalDocumentException invalidXml() {
		return new InvalidFiscalDocumentException(FiscalErrorCodes.XML_INVALID,
				"O XML fiscal está vazio, inválido ou não corresponde a uma NFC-e legível.");
	}

	private static InvalidFiscalDocumentException invalidField() {
		return new InvalidFiscalDocumentException(FiscalErrorCodes.XML_FIELD_INVALID,
				"O XML fiscal contém um campo obrigatório inválido.");
	}

}