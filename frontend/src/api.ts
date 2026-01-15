import { User, Wallet, Transaction, StartupWithWallet, UserRole, StartupApiProvider, Prepayment, Authorization, CompuXAccount } from './types'

const API_BASE = '/api'

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  })
  if (!res.ok) {
    const error = await res.json()
    throw new Error(error.detail || 'Request failed')
  }
  return res.json()
}

// Auth
export const login = (username: string, password: string) =>
  request<User>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })

export const register = (username: string, password: string, role: UserRole) =>
  request<User>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password, role }),
  })

// Users
export const getUsers = (role?: UserRole) =>
  request<User[]>(`/users${role ? `?role=${role}` : ''}`)

// Startups
export const getStartups = () =>
  request<StartupWithWallet[]>('/startups')

export const getStartup = (id: number) =>
  request<StartupWithWallet>(`/startups/${id}`)

// Wallets
export const createWallet = (userId: number) =>
  request<Wallet>('/wallets', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId }),
  })

export const getWallet = (walletId: number) =>
  request<Wallet>(`/wallets/${walletId}`)

export const getUserWallet = (userId: number) =>
  request<Wallet>(`/users/${userId}/wallet`)

export const updateWallet = (walletId: number, data: { balance?: number; status?: string }) =>
  request<Wallet>(`/wallets/${walletId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })

export const freezeWallet = (walletId: number) =>
  request<Wallet>(`/wallets/${walletId}/freeze`, { method: 'POST' })

export const unfreezeWallet = (walletId: number) =>
  request<Wallet>(`/wallets/${walletId}/unfreeze`, { method: 'POST' })

export const deleteWallet = (walletId: number) =>
  request<void>(`/wallets/${walletId}`, { method: 'DELETE' })

// Prepayments
export const createPrepayment = (startupId: number, amount: number) =>
  request<Prepayment>('/prepayments', {
    method: 'POST',
    body: JSON.stringify({ startup_id: startupId, amount }),
  })

export const getPrepayments = (startupId?: number) =>
  request<Prepayment[]>(`/prepayments${startupId ? `?startup_id=${startupId}` : ''}`)

// Authorizations (JIT)
export const createAuthorization = (startupId: number, providerId: number, amount: number) =>
  request<Authorization>('/authorize', {
    method: 'POST',
    body: JSON.stringify({ startup_id: startupId, provider_id: providerId, amount }),
  })

export const getAuthorizations = (params?: { startup_id?: number; provider_id?: number; status?: string }) => {
  const queryParts: string[] = []
  if (params?.startup_id) queryParts.push(`startup_id=${params.startup_id}`)
  if (params?.provider_id) queryParts.push(`provider_id=${params.provider_id}`)
  if (params?.status) queryParts.push(`status=${params.status}`)
  const query = queryParts.length ? `?${queryParts.join('&')}` : ''
  return request<Authorization[]>(`/authorizations${query}`)
}

// Settlement
export const settleAuthorization = (authorizationId: number) =>
  request<Authorization>(`/settle/${authorizationId}`, { method: 'POST' })

// CompuX Dashboard
export const getCompuXBalance = () =>
  request<CompuXAccount>('/compux/balance')

export const getCompuXPrepayments = () =>
  request<Prepayment[]>('/compux/prepayments')

export const getCompuXAuthorizations = (status?: string) =>
  request<Authorization[]>(`/compux/authorizations${status ? `?status=${status}` : ''}`)

// Transactions
export const getTransactions = (walletId?: number) =>
  request<Transaction[]>(`/transactions${walletId ? `?wallet_id=${walletId}` : ''}`)

// API Providers
export const getApiProviders = () =>
  request<User[]>('/api-providers')

export const getStartupApiProviders = (startupId: number) =>
  request<StartupApiProvider[]>(`/startups/${startupId}/api-providers`)

export const addStartupApiProvider = (startupId: number, providerId: number) =>
  request<{ message: string }>(`/startups/${startupId}/api-providers/${providerId}`, {
    method: 'POST',
  })

export const removeStartupApiProvider = (startupId: number, providerId: number) =>
  request<{ message: string }>(`/startups/${startupId}/api-providers/${providerId}`, {
    method: 'DELETE',
  })

export const purchaseApiCredit = (startupId: number, providerId: number, amount: number) =>
  request<{ message: string; amount: number; new_balance: number; new_credit: number }>(
    `/startups/${startupId}/api-providers/${providerId}/purchase?amount=${amount}`,
    { method: 'POST' }
  )

export const refundApiCredit = (startupId: number, providerId: number, amount: number) =>
  request<{ message: string; amount: number; new_balance: number; new_credit: number }>(
    `/startups/${startupId}/api-providers/${providerId}/refund?amount=${amount}`,
    { method: 'POST' }
  )
