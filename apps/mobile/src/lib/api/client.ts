import {
  ApiError,
  GENERIC_MESSAGES,
  isProblemDetail,
  messageForStatus,
  PROBLEM_JSON,
  type ProblemDetail,
} from './problem';

export const REQUEST_ID_HEADER = 'X-Request-Id';

export type AccessTokenProvider = () => Promise<string | null>;

export interface ApiClientOptions {
  baseUrl: string;
  /** Returns the current Firebase ID token, or null when no user is signed in. */
  getAccessToken?: AccessTokenProvider;
  fetch?: typeof fetch;
  timeoutMs?: number;
  generateRequestId?: () => string;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  headers?: Record<string, string>;
  /** Skip the Authorization header even when a token is available (public endpoints). */
  anonymous?: boolean;
  signal?: AbortSignal;
}

export interface ApiClient {
  request<T>(path: string, options?: RequestOptions): Promise<T>;
  get<T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>): Promise<T>;
  post<T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, 'method' | 'body'>
  ): Promise<T>;
  put<T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, 'method' | 'body'>
  ): Promise<T>;
  patch<T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, 'method' | 'body'>
  ): Promise<T>;
  delete<T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>): Promise<T>;
}

const DEFAULT_TIMEOUT_MS = 15_000;

/** Matches the API's accepted format for X-Request-Id ([A-Za-z0-9._-]{1,64}). */
export function defaultRequestId(): string {
  const time = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 12);
  return `app-${time}-${random}`;
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const fetchImpl = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const generateRequestId = options.generateRequestId ?? defaultRequestId;

  async function request<T>(path: string, requestOptions: RequestOptions = {}): Promise<T> {
    const url = buildUrl(baseUrl, path, requestOptions.query);
    const requestId = generateRequestId();
    const headers: Record<string, string> = {
      Accept: 'application/json, application/problem+json',
      [REQUEST_ID_HEADER]: requestId,
      ...requestOptions.headers,
    };

    if (!requestOptions.anonymous && options.getAccessToken) {
      const token = await options.getAccessToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }

    let body: string | undefined;
    if (requestOptions.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(requestOptions.body);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new TimeoutError()), timeoutMs);
    const abortFromCaller = () => controller.abort(requestOptions.signal?.reason);
    requestOptions.signal?.addEventListener('abort', abortFromCaller, { once: true });

    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: requestOptions.method ?? 'GET',
        headers,
        body,
        signal: controller.signal,
      });
    } catch (cause) {
      if (controller.signal.aborted && controller.signal.reason instanceof TimeoutError) {
        throw new ApiError({
          kind: 'timeout',
          message: GENERIC_MESSAGES.timeout,
          requestId,
          cause,
        });
      }
      throw new ApiError({ kind: 'network', message: GENERIC_MESSAGES.network, requestId, cause });
    } finally {
      clearTimeout(timeout);
      requestOptions.signal?.removeEventListener('abort', abortFromCaller);
    }

    const responseRequestId = response.headers.get(REQUEST_ID_HEADER) ?? requestId;

    if (!response.ok) {
      throw await toHttpError(response, responseRequestId);
    }
    if (response.status === 204) {
      return undefined as T;
    }
    const text = await response.text();
    if (text.length === 0) {
      return undefined as T;
    }
    try {
      return JSON.parse(text) as T;
    } catch (cause) {
      throw new ApiError({
        kind: 'parse',
        message: GENERIC_MESSAGES.parse,
        status: response.status,
        requestId: responseRequestId,
        cause,
      });
    }
  }

  return {
    request,
    get: (path, requestOptions) => request(path, { ...requestOptions, method: 'GET' }),
    post: (path, body, requestOptions) =>
      request(path, { ...requestOptions, method: 'POST', body }),
    put: (path, body, requestOptions) => request(path, { ...requestOptions, method: 'PUT', body }),
    patch: (path, body, requestOptions) =>
      request(path, { ...requestOptions, method: 'PATCH', body }),
    delete: (path, requestOptions) => request(path, { ...requestOptions, method: 'DELETE' }),
  };
}

class TimeoutError extends Error {
  constructor() {
    super('Request timed out');
    this.name = 'TimeoutError';
  }
}

function buildUrl(baseUrl: string, path: string, query?: RequestOptions['query']): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) {
      params.append(key, String(value));
    }
  }
  const queryString = params.toString();
  return `${baseUrl}${normalizedPath}${queryString ? `?${queryString}` : ''}`;
}

async function toHttpError(response: Response, requestId: string): Promise<ApiError> {
  let problem: ProblemDetail | undefined;
  const contentType = response.headers.get('Content-Type') ?? '';
  if (contentType.includes(PROBLEM_JSON) || contentType.includes('application/json')) {
    try {
      const parsed: unknown = await response.json();
      if (isProblemDetail(parsed)) {
        problem = parsed;
      }
    } catch {
      // A malformed error body must not hide the HTTP failure itself.
    }
  }
  return new ApiError({
    kind: 'http',
    status: response.status,
    problem,
    requestId: problem?.requestId ?? requestId,
    message: problem?.detail?.trim() || messageForStatus(response.status),
  });
}
