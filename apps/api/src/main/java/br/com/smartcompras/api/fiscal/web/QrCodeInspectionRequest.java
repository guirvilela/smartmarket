package br.com.smartcompras.api.fiscal.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@Schema(description = "Conteúdo lido de um QR Code de NFC-e.")
record QrCodeInspectionRequest(
		@Schema(description = "Texto do QR Code: a URL completa ou apenas o parâmetro p.",
				example = "https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p=31261221414958002061650050005379711951134300|3|1")
		@NotBlank(message = "informe o conteúdo do QR Code")
		@Size(max = 1024, message = "o conteúdo do QR Code é maior do que o esperado")
		String content) {
}
