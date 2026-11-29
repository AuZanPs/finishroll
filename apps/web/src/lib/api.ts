import type {
  ApiError as ApiErrorBody,
  BibSearchResult,
  CheckoutResponse,
  CreateEventInput,
  CreateOrderInput,
  Me,
  OrderView,
  PublicEvent,
  RemovalRequestInput,
  RemovalRequestView,
  StudioEventDetail,
  StudioEventSummary,
  StudioPhoto,
  StudioPhotoPage,
  StudioSales,
  UpdateEventInput,
  UpdatePhotoInput,
} from '@finishroll/shared';

/** What every failed request throws: the status, the API's code, and a message to show. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function fallbackMessage(status: number): string {
  if (status === 0) return 'You seem to be offline. Check your connection and try again.';
  if (status === 401) return 'Please sign in first.';
  if (status === 403) return "You don't have access to this.";
  if (status === 404) return "We couldn't find what you were looking for.";
  if (status === 409) return 'This already exists or just changed. Refresh and try again.';
  if (status === 413) return 'That file is too large.';
  if (status === 422 || status === 400) return 'Something in the form needs another look.';
  if (status === 429) return 'Too many tries. Wait a moment and try again.';
  return 'Something went wrong on our side. Try again in a moment.';
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof (value as { error: unknown }).error === 'string'
  );
}

/** Turn a failed response body into an ApiError with the API's own message when it has one. */
export function toApiError(status: number, body: unknown): ApiError {
  if (isErrorBody(body)) {
    return new ApiError(status, body.error, body.message?.trim() || fallbackMessage(status));
  }
  return new ApiError(status, 'unknown', fallbackMessage(status));
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? { Accept: 'application/json' } : {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network', fallbackMessage(0));
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) throw toApiError(res.status, data);
  return data as T;
}

function qs(params: Record<string, string | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const s = search.toString();
  return s ? `?${s}` : '';
}

const enc = encodeURIComponent;

export type PhotoFilter = 'all' | 'untagged' | 'hidden';

export const api = {
  me: () => request<Me>('GET', '/api/me'),

  events: {
    list: (q?: string) => request<PublicEvent[]>('GET', `/api/events${qs({ q: q?.trim() })}`),
    get: (slug: string) => request<PublicEvent>('GET', `/api/events/${enc(slug)}`),
    search: (slug: string, bib: string) =>
      request<BibSearchResult>('GET', `/api/events/${enc(slug)}/search${qs({ bib })}`),
    createOrder: (slug: string, input: CreateOrderInput) =>
      request<CheckoutResponse>('POST', `/api/events/${enc(slug)}/orders`, input),
  },

  orders: {
    get: (token: string) => request<OrderView>('GET', `/api/orders/${enc(token)}`),
  },

  photos: {
    requestRemoval: (photoId: string, input: RemovalRequestInput) =>
      request<{ ok: true }>('POST', `/api/photos/${enc(photoId)}/removal`, input),
  },

  studio: {
    events: () => request<StudioEventSummary[]>('GET', '/api/studio/events'),
    createEvent: (input: CreateEventInput) =>
      request<StudioEventDetail>('POST', '/api/studio/events', input),
    event: (id: string) => request<StudioEventDetail>('GET', `/api/studio/events/${enc(id)}`),
    updateEvent: (id: string, input: UpdateEventInput) =>
      request<StudioEventDetail>('PATCH', `/api/studio/events/${enc(id)}`, input),
    addMember: (id: string, email: string) =>
      request<StudioEventDetail>('POST', `/api/studio/events/${enc(id)}/members`, { email }),
    removeMember: (id: string, email: string) =>
      request<StudioEventDetail>(
        'DELETE',
        `/api/studio/events/${enc(id)}/members/${enc(email)}`,
      ),
    photos: (id: string, params: { filter: PhotoFilter; bib?: string; cursor?: string | null }) =>
      request<StudioPhotoPage>(
        'GET',
        `/api/studio/events/${enc(id)}/photos${qs({
          filter: params.filter,
          bib: params.bib,
          cursor: params.cursor ?? undefined,
        })}`,
      ),
    updatePhoto: (photoId: string, input: UpdatePhotoInput) =>
      request<StudioPhoto>('PATCH', `/api/studio/photos/${enc(photoId)}`, input),
    rereadPhoto: (photoId: string) =>
      request<StudioPhoto>('POST', `/api/studio/photos/${enc(photoId)}/reread`),
    deletePhoto: (photoId: string) =>
      request<{ ok: true }>('DELETE', `/api/studio/photos/${enc(photoId)}`),
    sales: (id: string) => request<StudioSales>('GET', `/api/studio/events/${enc(id)}/sales`),
    removals: (id: string) =>
      request<RemovalRequestView[]>('GET', `/api/studio/events/${enc(id)}/removals`),
    resolveRemoval: (removalId: string, action: 'remove' | 'keep') =>
      request<{ ok: true }>('POST', `/api/studio/removals/${enc(removalId)}`, { action }),
    payoutsCsvUrl: (id: string) => `/api/studio/events/${enc(id)}/payouts.csv`,
    uploadUrl: (id: string) => `/api/studio/events/${enc(id)}/photos`,
  },
};

/** True when a request never reached the server. */
export function isOffline(error: unknown): boolean {
  return error instanceof ApiError && error.status === 0 && error.code === 'network';
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallbackMessage(500);
}
