import type { BibStatus, EventStatus, OrderStatus } from '@finishroll/shared';
import { LoadingMark } from '@/components/States';

export const STATUS_LABEL: Record<EventStatus, string> = {
  draft: 'Draft',
  published: 'Live',
  archived: 'Archived',
};

export function StatusBadge({ status }: { status: EventStatus }) {
  const cls =
    status === 'published' ? 'badge badge--success' : status === 'archived' ? 'badge' : 'badge badge--outline';
  return <span className={cls}>{STATUS_LABEL[status]}</span>;
}

const BIB_STATUS: Record<BibStatus, { label: string; cls: string }> = {
  pending: { label: 'Reading bib', cls: 'badge' },
  done: { label: 'Bib read', cls: 'badge badge--success' },
  failed: { label: "Couldn't read", cls: 'badge badge--error' },
  manual: { label: 'Typed in', cls: 'badge badge--outline' },
};

export function BibStatusBadge({ status }: { status: BibStatus }) {
  const s = BIB_STATUS[status];
  return (
    <span className={s.cls}>
      {status === 'pending' ? <LoadingMark size={12} /> : null}
      {s.label}
    </span>
  );
}

const ORDER_STATUS: Record<OrderStatus, { label: string; cls: string }> = {
  paid: { label: 'Paid', cls: 'badge badge--success' },
  pending: { label: 'Pending', cls: 'badge badge--warning' },
  expired: { label: 'Expired', cls: 'badge' },
  failed: { label: 'Failed', cls: 'badge badge--error' },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const s = ORDER_STATUS[status];
  return <span className={s.cls}>{s.label}</span>;
}

export type WorkspaceTab = 'overview' | 'upload' | 'photos' | 'sales' | 'team' | 'settings' | 'removals';

export const eventKey = (id: string) => ['studio', 'event', id] as const;
export const photosKey = (id: string) => ['studio', 'photos', id] as const;
export const removalsKey = (id: string) => ['studio', 'removals', id] as const;
export const salesKey = (id: string) => ['studio', 'sales', id] as const;
