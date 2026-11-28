import { useCurrentUserStore } from './current-user-store'

/** Same-origin prefix; Vite's dev server proxies it to the NestJS API. */
const API_BASE = import.meta.env.VITE_API_URL ?? '/api'

export type Role = 'requester' | 'supervisor' | 'department_manager'
export type Criticality = 'A' | 'B' | 'C'

export interface User {
  id: number
  username: string
  fullName: string
  role: Role
}

export interface Equipment {
  id: number
  tagNo: string
  name: string
  location: string
  criticality: Criticality
  /** YYYY-MM-DD */
  currentDueDate: string
  /** Current due date is before today (Asia/Bangkok), computed by the API. */
  isOverdue: boolean
}

export type DeferralStatus = 'pending' | 'approved' | 'rejected' | 'expired'

export interface SubmitDeferralInput {
  equipmentId: number
  /** YYYY-MM-DD */
  requestedDueDate: string
  reason: string
}

export interface DeferralRequest {
  id: number
  cycleId: number
  equipmentId: number
  requestedById: number
  previousDueDate: string
  requestedDueDate: string
  reason: string
  status: DeferralStatus
  decidedById: number | null
  decidedAt: string | null
  decisionNote: string | null
  createdAt: string
}

/** Standard requests are decided by `deferral.approve`; over-limit ones by `deferral.approve_over_limit`. */
export type RequiredLevel = 'standard' | 'over_limit'

export interface PendingDeferralRequest {
  id: number
  equipment: Pick<Equipment, 'id' | 'tagNo' | 'name' | 'location' | 'criticality' | 'currentDueDate'>
  requester: Pick<User, 'id' | 'fullName'>
  previousDueDate: string
  requestedDueDate: string
  reason: string
  createdAt: string
  requiredLevel: RequiredLevel
  /** The requested date is before today (Asia/Bangkok): it can only be closed, not approved or rejected. */
  isExpired: boolean
  /** Whether the current user may decide it (or close it, once expired), computed by the API. */
  canDecide: boolean
}

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Fetches JSON from the API as the current user (X-User-Id header). */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const userId = useCurrentUserStore.getState().currentUserId
  if (userId !== null) headers.set('X-User-Id', String(userId))
  if (init.body !== undefined) headers.set('Content-Type', 'application/json')

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers })
  const body: unknown = res.status === 204 ? undefined : await res.json().catch(() => undefined)
  if (!res.ok) {
    const message =
      typeof body === 'object' && body !== null && 'message' in body
        ? String((body as { message: unknown }).message)
        : res.statusText
    throw new ApiError(res.status, message)
  }
  return body as T
}

export const api = {
  users: () => apiFetch<User[]>('/users'),
  equipment: () => apiFetch<Equipment[]>('/equipment'),
  submitDeferral: (input: SubmitDeferralInput) =>
    apiFetch<DeferralRequest>('/deferral-requests', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  pendingDeferrals: () => apiFetch<PendingDeferralRequest[]>('/deferral-requests?status=pending'),
  approveDeferral: (id: number) =>
    apiFetch<DeferralRequest>(`/deferral-requests/${id}/approve`, { method: 'POST' }),
  rejectDeferral: ({ id, decisionNote }: { id: number; decisionNote: string }) =>
    apiFetch<DeferralRequest>(`/deferral-requests/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ decisionNote }),
    }),
  closeDeferral: (id: number) =>
    apiFetch<DeferralRequest>(`/deferral-requests/${id}/close`, { method: 'POST' }),
}
