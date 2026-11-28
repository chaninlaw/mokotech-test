import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { api } from './api'
import type { ListParams } from './api'

export const usersKey = ['users'] as const
export const equipmentKey = ['equipment'] as const
export const deferralRequestsKey = ['deferral-requests'] as const

export const usersQuery = queryOptions({
  queryKey: usersKey,
  queryFn: api.users,
})

// Every key below sits under equipmentKey or deferralRequestsKey, so a mutation
// that invalidates the prefix refreshes every page and every single item.

export const equipmentQuery = (params: ListParams) =>
  queryOptions({
    queryKey: [...equipmentKey, 'list', params],
    queryFn: () => api.equipment(params),
    // Keep the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  })

export const equipmentByIdQuery = (id: number) =>
  queryOptions({
    queryKey: [...equipmentKey, 'item', id],
    queryFn: () => api.equipmentById(id),
  })

export const pendingDeferralsQuery = (params: ListParams) =>
  queryOptions({
    queryKey: [...deferralRequestsKey, 'pending', params],
    queryFn: () => api.pendingDeferrals(params),
    placeholderData: keepPreviousData,
  })
