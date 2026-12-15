import { fetchCompanyByCnpj } from '@/lib/brasilapi';

function mockFetchOnce(response: Partial<Response>) {
  globalThis.fetch = jest.fn().mockResolvedValue(response) as unknown as typeof fetch;
}

describe('fetchCompanyByCnpj', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('keeps only the allowed fields from the response, ignoring everything else (e.g. "qsa")', async () => {
    mockFetchOnce({
      ok: true,
      json: async () => ({
        razao_social: 'MAGLIONI RIBEIRO & CIA LTDA',
        nome_fantasia: 'PRINCESA',
        cnae_fiscal: 4711302,
        cnae_fiscal_descricao: 'Comércio varejista de mercadorias em geral - supermercados',
        uf: 'MG',
        qsa: [{ nome_socio: 'Alguém' }],
      }),
    });

    const company = await fetchCompanyByCnpj('21.414.958/0002-61');

    expect(fetch).toHaveBeenCalledWith('https://brasilapi.com.br/api/cnpj/v1/21414958000261');
    expect(company).toEqual({
      razao_social: 'MAGLIONI RIBEIRO & CIA LTDA',
      nome_fantasia: 'PRINCESA',
      descricao_tipo_de_logradouro: null,
      logradouro: null,
      numero: null,
      bairro: null,
      municipio: null,
      uf: 'MG',
      cep: null,
      cnae_fiscal: 4711302,
      cnae_fiscal_descricao: 'Comércio varejista de mercadorias em geral - supermercados',
    });
    expect(company).not.toHaveProperty('qsa');
  });

  it('returns null without fetching for a CNPJ with the wrong length', async () => {
    mockFetchOnce({ ok: true, json: async () => ({}) });
    expect(await fetchCompanyByCnpj('123')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('returns null on a non-OK response, a network failure or a malformed body', async () => {
    mockFetchOnce({ ok: false, json: async () => ({}) });
    expect(await fetchCompanyByCnpj('21414958000261')).toBeNull();

    globalThis.fetch = jest.fn().mockRejectedValue(
      new Error('network down')
    ) as unknown as typeof fetch;
    expect(await fetchCompanyByCnpj('21414958000261')).toBeNull();

    mockFetchOnce({ ok: true, json: async () => null });
    expect(await fetchCompanyByCnpj('21414958000261')).toBeNull();
  });
});
