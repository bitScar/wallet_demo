export type UserRole = 'admin' | 'startup' | 'api_provider'
export type WalletStatus = 'active' | 'frozen'
export type PrepaymentStatus = 'pending' | 'completed'
export type AuthorizationStatus = 'pending' | 'settled'
export type TransactionType = 'prepayment' | 'authorization' | 'settlement' | 'payment' | 'refund'

export interface User {
  id: number
  username: string
  role: UserRole
  created_at: string
}

export interface Wallet {
  id: number
  user_id: number
  balance: number
  status: WalletStatus
  created_at: string
  updated_at: string
}

export interface Transaction {
  id: number
  from_wallet_id: number | null
  to_wallet_id: number | null
  amount: number
  type: TransactionType
  reference_id: number | null
  created_at: string
}

export interface StartupWithWallet extends User {
  wallet: Wallet | null
}

export interface StartupApiProvider extends User {
  credit: number
}

export interface Prepayment {
  id: number
  startup_id: number
  startup_name: string | null
  amount: number
  status: PrepaymentStatus
  created_at: string
}

export interface Authorization {
  id: number
  startup_id: number
  startup_name: string | null
  provider_id: number
  provider_name: string | null
  amount: number
  status: AuthorizationStatus
  created_at: string
  settled_at: string | null
}

export interface CompuXAccount {
  id: number
  balance: number
  updated_at: string
}
