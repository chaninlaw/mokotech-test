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
}
