import { api } from './axios'
import type { LedgerEntry, RefundRequest, Wallet } from '../types'

export async function getWallet(userId: string) {
  const response = await api.get(`/wallets/user/${userId}`)
  return response.data as Wallet
}

export async function createWalletCheckout(walletId: string, userId: string, amount: number) {
  const response = await api.post('/wallets/checkout', { walletId, userId, amount })
  return response.data as { checkoutUrl: string }
}

export async function transferMoney(input: {
  recipientEmail: string
  amount: number
}) {
  const response = await api.post('/wallets/transfer', input)
  return response.data as {
    referenceId: string
    senderBalance: string
    recipientBalance: string
  }
}

export async function getLedger(userId: string, admin: boolean) {
  const url = admin ? '/wallets/ledger' : `/wallets/ledger/user/${userId}`
  const response = await api.get(url)
  return response.data as LedgerEntry[]
}

export async function getRefundCandidates() {
  const response = await api.get('/wallets/refund/candidates')
  return response.data as LedgerEntry[]
}

export async function createRefundRequest(input: {
  transferReferenceId: string
  amount: number
  reason: string
  customReason?: string
}) {
  const response = await api.post('/wallets/refund/request', input)
  return response.data as RefundRequest
}

export async function getUserRefundRequests() {
  const response = await api.get('/wallets/refund/user')
  return response.data as RefundRequest[]
}

export async function getAdminRefundRequests() {
  const response = await api.get('/wallets/refund/admin')
  return response.data as RefundRequest[]
}

export async function approveRefund(refundId: string) {
  const response = await api.post(`/wallets/refund/${refundId}/approve`)
  return response.data as RefundRequest
}

export async function rejectRefund(refundId: string) {
  const response = await api.post(`/wallets/refund/${refundId}/reject`)
  return response.data as RefundRequest
}
