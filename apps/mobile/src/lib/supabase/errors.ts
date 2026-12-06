import type { AuthError, PostgrestError } from '@supabase/supabase-js';

/**
 * Database functions raise errors with a pt-BR message and a stable code in `hint`
 * (see supabase/migrations). This turns any Supabase failure into something the UI can show.
 */
export class AppError extends Error {
  readonly code: string;

  constructor(code: string, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AppError';
    this.code = code;
  }
}

const STABLE_CODE = /^[A-Z][A-Z0-9_]{2,60}$/;

export function fromPostgrestError(error: PostgrestError): AppError {
  const code =
    error.hint && STABLE_CODE.test(error.hint) ? error.hint : `DB_${error.code || 'UNKNOWN'}`;
  const message =
    error.code === '42501'
      ? error.message || 'Você não tem permissão para esta ação.'
      : error.message || 'Não foi possível concluir a operação.';
  return new AppError(code, message, { cause: error });
}

const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  email_not_confirmed: 'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.',
  user_already_exists: 'Já existe uma conta com este e-mail.',
  weak_password: 'A senha precisa ter pelo menos 8 caracteres.',
  over_request_rate_limit: 'Muitas tentativas em pouco tempo. Aguarde um instante.',
  email_address_invalid: 'Informe um e-mail válido.',
  signup_disabled: 'O cadastro de novas contas está desativado.',
};

export function fromAuthError(error: AuthError): AppError {
  const code = error.code ?? 'AUTH_UNKNOWN';
  const message =
    AUTH_MESSAGES[code] ??
    (error.status === 0 || /network/i.test(error.message)
      ? 'Sem conexão com o servidor. Verifique sua internet e tente de novo.'
      : 'Não foi possível entrar. Tente de novo.');
  return new AppError(`AUTH_${code.toUpperCase()}`, message, { cause: error });
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  if (isPostgrestError(error)) {
    return fromPostgrestError(error);
  }
  if (isAuthError(error)) {
    return fromAuthError(error);
  }
  if (error instanceof Error) {
    if (/network request failed|failed to fetch/i.test(error.message)) {
      return new AppError(
        'NETWORK',
        'Sem conexão com o servidor. Verifique sua internet e tente de novo.',
        {
          cause: error,
        }
      );
    }
    return new AppError('UNKNOWN', error.message || 'Algo deu errado. Tente de novo.', {
      cause: error,
    });
  }
  return new AppError('UNKNOWN', 'Algo deu errado. Tente de novo.');
}

function isPostgrestError(error: unknown): error is PostgrestError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    'details' in error &&
    'hint' in error &&
    'message' in error
  );
}

function isAuthError(error: unknown): error is AuthError {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { __isAuthError?: boolean }).__isAuthError === true
  );
}
