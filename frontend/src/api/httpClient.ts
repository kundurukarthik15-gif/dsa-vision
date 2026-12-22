import type { ApiErrorResponse } from './traces';

export function buildApiUrl(path: string, baseOverride?: string): string {
  const envBase =
    baseOverride ??
    ((import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_API_BASE_URL ??
      '');
  const trimmedBase = envBase.trim().replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return trimmedBase ? `${trimmedBase}${normalizedPath}` : normalizedPath;
}

export class ApiHttpError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
    this.code = code;
  }
}

export async function authorizedJsonRequest<TResponse>(
  url: string,
  accessToken: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    signal?: AbortSignal;
  } = {}
): Promise<TResponse> {
  const token = accessToken.trim();
  if (!token) {
    throw new ApiHttpError(401, 'Missing authentication access token.');
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let res: Response;
  try {
    res = await fetch(buildApiUrl(url), {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw error;
    }
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Failed to connect to backend server: ${detail}. Ensure backend is running.`
    );
  }

  let parsedBody: unknown = null;
  try {
    parsedBody = await res.json();
  } catch {
    parsedBody = null;
  }

  if (!res.ok) {
    const errObj =
      parsedBody && typeof parsedBody === 'object'
        ? (parsedBody as ApiErrorResponse & { code?: string })
        : null;
    const message =
      errObj?.message ||
      errObj?.error ||
      `HTTP ${res.status} ${res.statusText}`.trim();

    if (res.status === 401) {
      throw new ApiHttpError(401, message || 'Session expired or invalid. Please sign in again.');
    }
    if (res.status === 403) {
      throw new ApiHttpError(403, message || 'Access denied.');
    }
    if (res.status === 404) {
      throw new ApiHttpError(404, message || 'Requested resource was not found.');
    }

    throw new ApiHttpError(res.status, message, errObj?.code);
  }

  return parsedBody as TResponse;
}
