/**
 * Public company data from BrasilAPI (https://brasilapi.com.br/api/cnpj/v1/{cnpj}), restricted to the
 * fields the app actually reads. The real response carries much more (including partner/shareholder
 * data, "qsa") — that and anything else is ignored and never stored (see docs/adr/0003-supabase-backend.md).
 */
export interface BrasilApiCompany {
  razao_social: string | null;
  nome_fantasia: string | null;
  descricao_tipo_de_logradouro: string | null;
  logradouro: string | null;
  numero: string | null;
  bairro: string | null;
  municipio: string | null;
  uf: string | null;
  cep: string | null;
  cnae_fiscal: number | null;
  cnae_fiscal_descricao: string | null;
}

const BRASILAPI_CNPJ_URL = 'https://brasilapi.com.br/api/cnpj/v1';

/**
 * Fetches public company data for a CNPJ. Returns `null` on any failure (network, 404, rate limit,
 * malformed body): enrichment is a best-effort background step and must never block reading or saving
 * a receipt.
 */
export async function fetchCompanyByCnpj(cnpj: string): Promise<BrasilApiCompany | null> {
  const digits = cnpj.replace(/\D/g, '');
  if (digits.length !== 14) return null;
  try {
    const response = await fetch(`${BRASILAPI_CNPJ_URL}/${digits}`);
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<BrasilApiCompany> | null;
    if (!data || typeof data !== 'object') return null;
    return {
      razao_social: data.razao_social ?? null,
      nome_fantasia: data.nome_fantasia ?? null,
      descricao_tipo_de_logradouro: data.descricao_tipo_de_logradouro ?? null,
      logradouro: data.logradouro ?? null,
      numero: data.numero ?? null,
      bairro: data.bairro ?? null,
      municipio: data.municipio ?? null,
      uf: data.uf ?? null,
      cep: data.cep ?? null,
      cnae_fiscal: data.cnae_fiscal ?? null,
      cnae_fiscal_descricao: data.cnae_fiscal_descricao ?? null,
    };
  } catch {
    return null;
  }
}
