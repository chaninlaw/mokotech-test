import { queryOptions } from '@tanstack/react-query'
import { api } from './api'

export const usersKey = ['users'] as const
export const equipmentKey = ['equipment'] as const
export const deferralRequestsKey = ['deferral-requests'] as const

export const usersQuery = queryOptions({
  queryKey: usersKey,
  queryFn: api.users,
})

export const equipmentQuery = queryOptions({
  queryKey: equipmentKey,
  queryFn: api.equipment,
})

export const pendingDeferralsQuery = queryOptions({
  // Under deferralRequestsKey so every mutation that invalidates that prefix refreshes it.
  queryKey: [...deferralRequestsKey, 'pending'],
  queryFn: api.pendingDeferrals,
})
