import type {
  CustomerStatusResponse,
  EnrichedOrder,
  OrderDetailResponse,
  TodaysTenResponse,
} from './types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const body = (await res.json().catch(() => null)) as
    | { message?: string | string[] }
    | null;

  if (!res.ok) {
    const rawMsg = body?.message;
    const message = Array.isArray(rawMsg)
      ? rawMsg.join(' ')
      : rawMsg || `Request failed (${res.status})`;
    const error = new Error(message) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }

  return body as T;
}

export function fetchOrders(filters: {
  stage?: string;
  urgency?: string;
}): Promise<{ today: string; orders: EnrichedOrder[] }> {
  const params = new URLSearchParams();
  if (filters.stage) params.set('stage', filters.stage);
  if (filters.urgency) params.set('urgency', filters.urgency);
  const qs = params.toString();
  return requestJson(`/api/orders${qs ? `?${qs}` : ''}`);
}

export function fetchOrderDetail(
  reference: string,
): Promise<OrderDetailResponse> {
  return requestJson(`/api/orders/${encodeURIComponent(reference)}`);
}

export function advanceOrder(
  reference: string,
  actorName: string,
  expectedVersion: number,
): Promise<OrderDetailResponse> {
  return requestJson(`/api/orders/${encodeURIComponent(reference)}/advance`, {
    method: 'POST',
    body: JSON.stringify({ actorName, expectedVersion }),
  });
}

export function holdOrder(
  reference: string,
  actorName: string,
  expectedVersion: number,
  reason: string,
): Promise<OrderDetailResponse> {
  return requestJson(`/api/orders/${encodeURIComponent(reference)}/hold`, {
    method: 'POST',
    body: JSON.stringify({ actorName, expectedVersion, reason }),
  });
}

export function unholdOrder(
  reference: string,
  actorName: string,
  expectedVersion: number,
): Promise<OrderDetailResponse> {
  return requestJson(`/api/orders/${encodeURIComponent(reference)}/unhold`, {
    method: 'POST',
    body: JSON.stringify({ actorName, expectedVersion }),
  });
}

export function fetchTodaysTen(): Promise<TodaysTenResponse> {
  return requestJson('/api/orders/todays-ten');
}

export function lookupCustomerStatus(
  reference: string,
  email: string,
): Promise<CustomerStatusResponse> {
  return requestJson('/api/customer/status', {
    method: 'POST',
    body: JSON.stringify({ reference, email }),
  });
}
