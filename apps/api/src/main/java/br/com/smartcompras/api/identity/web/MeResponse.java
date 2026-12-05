package br.com.smartcompras.api.identity.web;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Usuário autenticado, conforme o token Firebase.")
record MeResponse(@Schema(description = "Firebase uid") String uid, String email, boolean emailVerified,
		@Schema(description = "Provedor usado no login, por exemplo password ou google.com") String signInProvider) {
}
