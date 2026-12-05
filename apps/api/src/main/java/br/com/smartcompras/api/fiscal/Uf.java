package br.com.smartcompras.api.fiscal;

import java.util.Arrays;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Brazilian federative units with the IBGE codes used in the NF-e/NFC-e access key (field cUF). */
public enum Uf {

	RO(11, "Rondônia"), AC(12, "Acre"), AM(13, "Amazonas"), RR(14, "Roraima"), PA(15, "Pará"), AP(16, "Amapá"),
	TO(17, "Tocantins"), MA(21, "Maranhão"), PI(22, "Piauí"), CE(23, "Ceará"), RN(24, "Rio Grande do Norte"),
	PB(25, "Paraíba"), PE(26, "Pernambuco"), AL(27, "Alagoas"), SE(28, "Sergipe"), BA(29, "Bahia"),
	MG(31, "Minas Gerais"), ES(32, "Espírito Santo"), RJ(33, "Rio de Janeiro"), SP(35, "São Paulo"),
	PR(41, "Paraná"), SC(42, "Santa Catarina"), RS(43, "Rio Grande do Sul"), MS(50, "Mato Grosso do Sul"),
	MT(51, "Mato Grosso"), GO(52, "Goiás"), DF(53, "Distrito Federal");

	private static final Map<Integer, Uf> BY_CODE = Arrays.stream(values())
		.collect(Collectors.toUnmodifiableMap(Uf::ibgeCode, Function.identity()));

	private final int ibgeCode;

	private final String displayName;

	Uf(int ibgeCode, String displayName) {
		this.ibgeCode = ibgeCode;
		this.displayName = displayName;
	}

	public int ibgeCode() {
		return this.ibgeCode;
	}

	public String displayName() {
		return this.displayName;
	}

	public static Optional<Uf> fromIbgeCode(int code) {
		return Optional.ofNullable(BY_CODE.get(code));
	}

}
