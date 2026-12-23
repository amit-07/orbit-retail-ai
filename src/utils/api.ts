import type {
  ClassifierResponse,
  ClassifierTestResponse,
  HealthStatus,
  IssueType,
  Priority,
  Ticket,
  TicketStatus,
  UserProfile,
} from '@/src/types/ticket';

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  status: number;
  code?: string;
  error: string;
}

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

// Session access token stays strictly in JS memory (never localStorage/sessionStorage)
let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  try {
    const response = await fetch(path, {
      ...options,
      headers,
    });

    let payload: Record<string, unknown> = {};
    try {
      payload = (await response.json()) as Record<string, unknown>;
    } catch {
      payload = {};
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        code: typeof payload.code === 'string' ? payload.code : undefined,
        error:
          typeof payload.error === 'string'
            ? payload.error
            : `Request failed (${response.status}). Please try again.`,
      };
    }

    return { ok: true, data: payload as T };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Network error. Please check your connection and try again.',
    };
  }
}

export function fetchHealth(): Promise<ApiResult<HealthStatus>> {
  return requestJson<HealthStatus>('/api/health');
}

export function fetchSchemaSql(): Promise<ApiResult<{ sql: string }>> {
  return requestJson<{ sql: string }>('/api/setup/sql');
}

export interface AuthResponse {
  accessToken?: string;
  user?: UserProfile;
  requiresLogin?: boolean;
  message?: string;
}

export function signupUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<ApiResult<AuthResponse>> {
  return requestJson<AuthResponse>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function loginUser(input: {
  email: string;
  password: string;
}): Promise<ApiResult<{ accessToken: string; user: UserProfile }>> {
  return requestJson<{ accessToken: string; user: UserProfile }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export function logoutUser(): Promise<ApiResult<{ ok: boolean }>> {
  return requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export function fetchCustomerTickets(): Promise<ApiResult<{ tickets: Ticket[] }>> {
  return requestJson<{ tickets: Ticket[] }>('/api/tickets');
}

export function createCustomerTicket(input: {
  type: IssueType;
  priority: Priority;
  description: string;
  image?: string;
}): Promise<ApiResult<{ ticket: Ticket }>> {
  return requestJson<{ ticket: Ticket }>('/api/tickets', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function sendCustomerFollowUp(
  ticketId: string,
  text: string,
): Promise<ApiResult<{ ticket: Ticket }>> {
  return requestJson<{ ticket: Ticket }>(
    `/api/tickets/${encodeURIComponent(ticketId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({ text }),
    },
  );
}

export function fetchAdminTickets(): Promise<ApiResult<{ tickets: Ticket[] }>> {
  return requestJson<{ tickets: Ticket[] }>('/api/admin/tickets');
}

export function sendAdminReply(
  ticketId: string,
  text: string,
): Promise<ApiResult<{ ticket: Ticket }>> {
  return requestJson<{ ticket: Ticket }>(
    `/api/admin/tickets/${encodeURIComponent(ticketId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({ text }),
    },
  );
}

export function updateAdminTicketStatus(
  ticketId: string,
  status: TicketStatus,
): Promise<ApiResult<{ ticket: Ticket }>> {
  return requestJson<{ ticket: Ticket }>(
    `/api/admin/tickets/${encodeURIComponent(ticketId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
  );
}

export function seedAdminSampleTickets(): Promise<
  ApiResult<{ added: number; tickets: Ticket[] }>
> {
  return requestJson<{ added: number; tickets: Ticket[] }>('/api/admin/seed', {
    method: 'POST',
  });
}

export function classifyAdminTickets(
  ticketIds?: string[],
): Promise<ApiResult<ClassifierResponse>> {
  return requestJson<ClassifierResponse>('/api/admin/classify', {
    method: 'POST',
    body: JSON.stringify(ticketIds && ticketIds.length > 0 ? { ticketIds } : {}),
  });
}

export function runAdminClassifierTest(): Promise<
  ApiResult<ClassifierTestResponse>
> {
  return requestJson<ClassifierTestResponse>('/api/admin/classify/test', {
    method: 'POST',
  });
}
