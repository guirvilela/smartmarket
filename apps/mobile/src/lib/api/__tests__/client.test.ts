import { ApiError, createApiClient, defaultRequestId, REQUEST_ID_HEADER } from '@/lib/api';

type FetchMock = jest.MockedFunction<typeof fetch>;

function jsonResponse(body: unknown, init: ResponseInit & { contentType?: string } = {}): Response {
  const { contentType = 'application/json', ...rest } = init;
  return new Response(JSON.stringify(body), {
    status: 200,
    ...rest,
    headers: { 'Content-Type': contentType, ...(rest.headers as Record<string, string>) },
  });
}

function lastRequest(fetchMock: FetchMock): { url: string; init: RequestInit } {
  const call = fetchMock.mock.calls.at(-1);
  if (!call) throw new Error('fetch was not called');
  return { url: String(call[0]), init: call[1] ?? {} };
}

function headersOf(init: RequestInit): Record<string, string> {
  return init.headers as Record<string, string>;
}

describe('createApiClient', () => {
  let fetchMock: FetchMock;

  beforeEach(() => {
    fetchMock = jest.fn() as FetchMock;
  });

  it('sends Accept, a request id and the bearer token, and parses JSON', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ uid: 'u1' }));
    const client = createApiClient({
      baseUrl: 'http://api.test/',
      fetch: fetchMock,
      getAccessToken: async () => 'token-123',
      generateRequestId: () => 'req-1',
    });

    const result = await client.get<{ uid: string }>('api/v1/me');

    expect(result).toEqual({ uid: 'u1' });
    const { url, init } = lastRequest(fetchMock);
    expect(url).toBe('http://api.test/api/v1/me');
    expect(init.method).toBe('GET');
    expect(headersOf(init)).toMatchObject({
      Accept: 'application/json, application/problem+json',
      Authorization: 'Bearer token-123',
      [REQUEST_ID_HEADER]: 'req-1',
    });
    expect(init.body).toBeUndefined();
  });

  it('omits Authorization when there is no session or the call is anonymous', async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ status: 'UP' }));
    const getAccessToken = jest.fn(async () => 'token-123');
    const client = createApiClient({
      baseUrl: 'http://api.test',
      fetch: fetchMock,
      getAccessToken,
    });

    await client.get('/actuator/health', { anonymous: true });
    expect(headersOf(lastRequest(fetchMock).init)).not.toHaveProperty('Authorization');
    expect(getAccessToken).not.toHaveBeenCalled();

    const signedOut = createApiClient({
      baseUrl: 'http://api.test',
      fetch: fetchMock,
      getAccessToken: async () => null,
    });
    await signedOut.get('/api/v1/me');
    expect(headersOf(lastRequest(fetchMock).init)).not.toHaveProperty('Authorization');
  });

  it('serializes JSON bodies and query parameters', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    const client = createApiClient({ baseUrl: 'http://api.test', fetch: fetchMock });

    const result = await client.post(
      '/api/v1/lists',
      { name: 'Feira' },
      { query: { dryRun: true, skip: undefined, page: 2 } }
    );

    expect(result).toBeUndefined();
    const { url, init } = lastRequest(fetchMock);
    expect(url).toBe('http://api.test/api/v1/lists?dryRun=true&page=2');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"name":"Feira"}');
    expect(headersOf(init)['Content-Type']).toBe('application/json');
  });

  it('turns problem+json errors into ApiError with the API detail and request id', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          status: 401,
          title: 'Unauthorized',
          detail: 'Autenticação necessária: envie um token de acesso válido.',
          instance: '/api/v1/me',
          requestId: 'srv-42',
        },
        {
          status: 401,
          contentType: 'application/problem+json',
          headers: { [REQUEST_ID_HEADER]: 'srv-42' },
        }
      )
    );
    const client = createApiClient({ baseUrl: 'http://api.test', fetch: fetchMock });

    const error = await client.get('/api/v1/me').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.kind).toBe('http');
    expect(apiError.status).toBe(401);
    expect(apiError.isUnauthorized).toBe(true);
    expect(apiError.message).toBe('Autenticação necessária: envie um token de acesso válido.');
    expect(apiError.requestId).toBe('srv-42');
    expect(apiError.problem?.instance).toBe('/api/v1/me');
  });

  it('falls back to a generic message when the error body is not a problem document', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Bad gateway</html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html' },
      })
    );
    const client = createApiClient({
      baseUrl: 'http://api.test',
      fetch: fetchMock,
      generateRequestId: () => 'req-9',
    });

    const error = (await client.get('/api/v1/me').catch((e: unknown) => e)) as ApiError;

    expect(error.status).toBe(502);
    expect(error.problem).toBeUndefined();
    expect(error.requestId).toBe('req-9');
    expect(error.message).toBe('O servidor encontrou um problema. Tente de novo em instantes.');
  });

  it('reports network failures as ApiError of kind network', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    const client = createApiClient({ baseUrl: 'http://api.test', fetch: fetchMock });

    const error = (await client.get('/actuator/health').catch((e: unknown) => e)) as ApiError;

    expect(error).toBeInstanceOf(ApiError);
    expect(error.kind).toBe('network');
    expect(error.status).toBeUndefined();
    expect(error.message).toBe(
      'Sem conexão com o servidor. Verifique sua internet e tente de novo.'
    );
  });

  it('aborts slow requests after the timeout', async () => {
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        })
    );
    const client = createApiClient({ baseUrl: 'http://api.test', fetch: fetchMock, timeoutMs: 10 });

    const error = (await client.get('/slow').catch((e: unknown) => e)) as ApiError;

    expect(error.kind).toBe('timeout');
    expect(error.message).toBe('O servidor demorou para responder. Tente de novo.');
  });

  it('reports non-JSON success bodies as parse errors', async () => {
    fetchMock.mockResolvedValue(
      new Response('not json', { status: 200, headers: { 'Content-Type': 'text/plain' } })
    );
    const client = createApiClient({ baseUrl: 'http://api.test', fetch: fetchMock });

    const error = (await client.get('/weird').catch((e: unknown) => e)) as ApiError;

    expect(error.kind).toBe('parse');
    expect(error.status).toBe(200);
  });
});

describe('defaultRequestId', () => {
  it('produces ids the API accepts and that differ between calls', () => {
    const first = defaultRequestId();
    const second = defaultRequestId();
    expect(first).toMatch(/^[A-Za-z0-9._-]{1,64}$/);
    expect(first).not.toBe(second);
  });
});
