package br.com.smartcompras.api.fiscal.portal;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import br.com.smartcompras.api.fiscal.FiscalEnvironment;
import br.com.smartcompras.api.fiscal.Uf;

import org.jspecify.annotations.Nullable;

/**
 * Official NFC-e consultation endpoint of a UF and what the app can do with it.
 *
 * @param uf the federative unit
 * @param productionUrl QR Code consultation URL for production documents (without the {@code p} parameter)
 * @param homologationUrl same for homologation documents, when the UF publishes one
 * @param alternativeHosts other hosts the UF has printed in QR Codes (older or mirrored portals)
 * @param htmlImportSupported whether the API has a parser for this portal's HTML (see ImportMethod)
 */
public record UfPortal(Uf uf, URI productionUrl, @Nullable URI homologationUrl, Set<String> alternativeHosts,
		boolean htmlImportSupported) {

	public UfPortal {
		alternativeHosts = Set.copyOf(alternativeHosts);
	}

	/** Every host this UF is known to use, lower-case. Used as the allowlist for WebView navigation. */
	public Set<String> knownHosts() {
		Set<String> hosts = new HashSet<>(this.alternativeHosts);
		hosts.add(this.productionUrl.getHost().toLowerCase(Locale.ROOT));
		if (this.homologationUrl != null) {
			hosts.add(this.homologationUrl.getHost().toLowerCase(Locale.ROOT));
		}
		return Set.copyOf(hosts);
	}

	public boolean recognizes(@Nullable String host) {
		return host != null && knownHosts().contains(host.toLowerCase(Locale.ROOT));
	}

	/** Builds the consultation URL for a QR Code payload, always on an official host. */
	public URI consultationUrl(FiscalEnvironment environment, String payload) {
		URI base = (environment == FiscalEnvironment.HOMOLOGATION && this.homologationUrl != null) ? this.homologationUrl
				: this.productionUrl;
		String encoded = URLEncoder.encode(payload, StandardCharsets.UTF_8);
		return URI.create(base + "?p=" + encoded);
	}

	public List<ImportMethod> importMethods() {
		return this.htmlImportSupported ? List.of(ImportMethod.ASSISTED_WEBVIEW, ImportMethod.XML_UPLOAD, ImportMethod.MANUAL)
				: List.of(ImportMethod.XML_UPLOAD, ImportMethod.MANUAL);
	}

}
