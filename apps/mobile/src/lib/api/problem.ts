/**
 * RFC 9457 problem document, as produced by the API for every error (see ADR-0002).
 */
export interface ProblemDetail {
  type?: string;
  title?: string;
  status: number;
  detail?: string;
  instance?: string;
  requestId?: string;
  [extension: string]: unknown;
}

export const PROBLEM_JSON = 'application/problem+json';

export function isProblemDetail(value: unknown): value is ProblemDetail {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { status?: unknown }).status === 'number'
  );
}

export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'parse';

/**
 * Single error type surfaced by the API client. `message` is safe to show to the user: it is the
 * API's pt-BR `detail` when available, otherwise a generic text for the failure kind.
 */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | undefined;
  readonly problem: ProblemDetail | undefined;
  readonly requestId: string | undefined;

  constructor(options: {
    kind: ApiErrorKind;
    message: string;
    status?: number;
    problem?: ProblemDetail;
    requestId?: string;
    cause?: unknown;
  }) {
    super(options.message, { cause: options.cause });
    this.name = 'ApiError';
    this.kind = options.kind;
    this.status = options.status;
    this.problem = options.problem;
    this.requestId = options.requestId ?? options.problem?.requestId;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  get isForbidden(): boolean {
    return this.status === 403;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }
}

export const GENERIC_MESSAGES: Record<ApiErrorKind, string> = {
  http: 'Não foi possível concluir a operação.',
  network: 'Sem conexão com o servidor. Verifique sua internet e tente de novo.',
  timeout: 'O servidor demorou para responder. Tente de novo.',
  parse: 'O servidor respondeu em um formato inesperado.',
};

export function messageForStatus(status: number): string {
  if (status === 401) return 'Sua sessão expirou. Entre de novo para continuar.';
  if (status === 403) return 'Você não tem acesso a este recurso.';
  if (status === 404) return 'Não encontramos o que você procurou.';
  if (status === 429) return 'Muitas tentativas em pouco tempo. Aguarde um instante.';
  if (status >= 500) return 'O servidor encontrou um problema. Tente de novo em instantes.';
  return GENERIC_MESSAGES.http;
}
