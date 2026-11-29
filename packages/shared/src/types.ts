/**
 * The JSON the API returns. The web app imports these, so a change here is
 * a type error on both sides rather than a silent mismatch.
 */
export type EventMode = 'sell' | 'free';
export type EventStatus = 'draft' | 'published' | 'archived';
export type BibStatus = 'pending' | 'done' | 'failed' | 'manual';
export type OrderStatus = 'pending' | 'paid' | 'expired' | 'failed';

export type Me = {
  id: string;
  name: string;
  email: string;
};

/** An event as anyone may see it. */
export type PublicEvent = {
  id: string;
  slug: string;
  name: string;
  date: string;
  city: string;
  mode: EventMode;
  description: string | null;
  pricePerPhoto: number;
  bundlePrice: number;
  photoCount: number;
  coverUrl: string | null;
};

export type PublicPhoto = {
  id: string;
  thumbUrl: string;
  previewUrl: string;
  width: number;
  height: number;
  /** Only on free events: the original, ready to save. */
  downloadUrl: string | null;
};

export type BibSearchResult = {
  bib: string;
  photos: PublicPhoto[];
  /** True while some photos still wait for their bibs to be read. */
  stillIndexing: boolean;
};

export type CheckoutResponse = {
  orderId: string;
  token: string;
  amount: number;
  /** Where to send the runner: Midtrans Snap, or the order page for a free order. */
  redirectUrl: string;
  snapToken: string | null;
};

export type OrderView = {
  token: string;
  status: OrderStatus;
  email: string;
  bib: string;
  kind: 'photos' | 'bundle' | 'free';
  amount: number;
  createdAt: string;
  paidAt: string | null;
  event: { slug: string; name: string; date: string; city: string };
  /** Empty until paid. */
  downloads: { photoId: string; thumbUrl: string; downloadUrl: string }[];
  itemCount: number;
};

export type StudioEventSummary = {
  id: string;
  slug: string;
  name: string;
  date: string;
  city: string;
  mode: EventMode;
  status: EventStatus;
  role: 'owner' | 'photographer';
  photoCount: number;
  revenue: number;
};

export type StudioEventDetail = StudioEventSummary & {
  description: string | null;
  pricePerPhoto: number;
  bundlePrice: number;
  photographerSharePct: number;
  platformFeePct: number;
  stats: {
    photos: number;
    tagged: number;
    pending: number;
    untagged: number;
    bibs: number;
    orders: number;
    revenue: number;
    myEarnings: number;
  };
  members: { email: string; role: 'owner' | 'photographer'; name: string | null; joined: boolean }[];
};

export type StudioPhoto = {
  id: string;
  thumbUrl: string;
  previewUrl: string;
  width: number;
  height: number;
  bibs: string[];
  bibStatus: BibStatus;
  hidden: boolean;
  photographer: string | null;
  createdAt: string;
};

export type StudioPhotoPage = {
  photos: StudioPhoto[];
  nextCursor: string | null;
};

export type StudioSales = {
  orders: {
    id: string;
    email: string;
    bib: string;
    kind: 'photos' | 'bundle' | 'free';
    amount: number;
    status: OrderStatus;
    createdAt: string;
  }[];
  totals: {
    gross: number;
    platform: number;
    organizer: number;
    photographers: { userId: string; name: string; email: string; amount: number }[];
  };
};

export type RemovalRequestView = {
  id: string;
  photoId: string;
  thumbUrl: string;
  email: string;
  reason: string;
  status: 'open' | 'removed' | 'kept';
  createdAt: string;
};

export type ApiError = { error: string; message?: string };
