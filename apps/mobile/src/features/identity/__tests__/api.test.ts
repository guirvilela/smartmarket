import { createApiClient } from '@/lib/api';

import { getApiHealth, getMe } from '../api';

type FetchMock = jest.MockedFunction<typeof fetch>;

function fetchReturning(body: unknown): FetchMock {
  const fetchMock: FetchMock = jest.fn();
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  );
  return fetchMock;
}

function headersOfLastCall(fetchMock: FetchMock): Record<string, string> {
  return (fetchMock.mock.calls.at(-1)?.[1]?.headers ?? {}) as Record<string, string>;
}

describe('identity api', () => {
  it('getMe calls the authenticated endpoint', async () => {
    const fetchMock = fetchReturning({
      uid: 'u1',
      email: 'a@b.c',
      emailVerified: true,
      signInProvider: 'password',
    });
    const client = createApiClient({
      baseUrl: 'http://api.test',
      fetch: fetchMock,
      getAccessToken: async () => 't',
    });

    const me = await getMe(client);

    expect(me).toEqual({
      uid: 'u1',
      email: 'a@b.c',
      emailVerified: true,
      signInProvider: 'password',
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('http://api.test/api/v1/me');
    expect(headersOfLastCall(fetchMock).Authorization).toBe('Bearer t');
  });

  it('getApiHealth is anonymous', async () => {
    const fetchMock = fetchReturning({ status: 'UP' });
    const client = createApiClient({
      baseUrl: 'http://api.test',
      fetch: fetchMock,
      getAccessToken: async () => 't',
    });

    await expect(getApiHealth(client)).resolves.toEqual({ status: 'UP' });
    expect(headersOfLastCall(fetchMock)).not.toHaveProperty('Authorization');
  });
});
