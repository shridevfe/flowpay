export type AuthMode = 'login' | 'create'

export type User = {
  id: string
  name: string
  email: string
  phoneNumber: string | null
  role: string
}

export type Wallet = {
  id: string
  userId: string
  balance: string
  currency: string
  status: string
}

export type LedgerEntry = {
  id: string
  walletId: string
  userId: string
  entryType: 'credit' | 'debit'
  amount: string
  balanceBefore: string
  balanceAfter: string
  currency: string
  referenceType: 'deposit' | 'transfer' | 'refund'
  referenceId: string
  createdAt: string
  counterpartUserId?: string | null
  counterpartName?: string | null
}

export type RefundRequest = {
  id: string
  requesterUserId: string
  recipientUserId: string
  transferReferenceId: string
  amount: string
  reason: string
  customReason: string | null
  status: 'pending' | 'approved' | 'rejected'
  createdAt: string
}
