import { useEffect, useState, type FormEvent } from 'react'
import type { LedgerEntry, RefundRequest, User, Wallet } from '../types'
import {
  transferMoney,
  createWalletCheckout,
  getWallet,
  getLedger,
  getRefundCandidates,
  createRefundRequest,
  getAdminRefundRequests,
  getUserRefundRequests,
  approveRefund,
  rejectRefund,
} from '../api/wallets.api'
import { logout } from '../api/auth.api'

type Props = {
  user: User
  onLogout: () => void
}

export function Dashboard({ user, onLogout }: Props) {
  const [wallet, setWallet] = useState<Wallet | null>(null)
  const [selectedWallet, setSelectedWallet] = useState<Wallet | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [confirmTransferOpen, setConfirmTransferOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [recipientEmail, setRecipientEmail] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [ledger, setLedger] = useState<LedgerEntry[]>([])
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'deposit' | 'transfer' | 'refund'>('all')
  const [refundOpen, setRefundOpen] = useState(false)
  const [refundCandidates, setRefundCandidates] = useState<LedgerEntry[]>([])
  const [refundReferenceId, setRefundReferenceId] = useState('')
  const [refundAmount, setRefundAmount] = useState('')
  const [refundReason, setRefundReason] = useState('')
  const [customRefundReason, setCustomRefundReason] = useState('')
  const [refundRequests, setRefundRequests] = useState<RefundRequest[]>([])
  const [profileOpen, setProfileOpen] = useState(false)
  const [ledgerSearch, setLedgerSearch] = useState('')
  const [ledgerPage, setLedgerPage] = useState(1)
  const ledgerPageSize = 8

  async function loadData() {
    const [walletResult, ledgerResult] = await Promise.all([
      getWallet(user.id),
      getLedger(user.id, user.role === 'Admin'),
    ])
    setWallet(walletResult)
    setLedger(ledgerResult)

    if (user.role === 'Admin') {
      setRefundRequests(await getAdminRefundRequests())
    } else {
      setRefundRequests(await getUserRefundRequests())
    }
  }

  useEffect(() => {
    void loadData()
  }, [user.id])

  async function openAdd() {
    setWallet(await getWallet(user.id))
    setAmount('')
    setMessage('')
    setAddOpen(true)
  }

  async function openTransfer() {
    setWallet(await getWallet(user.id))
    setRecipientEmail('')
    setAmount('')
    setMessage('')
    setTransferOpen(true)
  }

  async function submitAdd(event: FormEvent) {
    event.preventDefault()
    if (!wallet) return
    setSubmitting(true)
    setMessage('')
    try {
      const result = await createWalletCheckout(wallet.id, user.id, Number(amount))
      window.location.assign(result.checkoutUrl)
    } catch (error: any) {
      setMessage(error.response?.data?.message ?? 'Unable to start payment')
    } finally {
      setSubmitting(false)
    }
  }

  async function submitTransfer(event: FormEvent) {
    event.preventDefault()
    if (!wallet) return
    setConfirmTransferOpen(true)
  }

  async function confirmTransfer() {
    if (!wallet) return
    setSubmitting(true)
    setMessage('')
    try {
      const result = await transferMoney({
        recipientEmail: recipientEmail.trim(),
        amount: Number(amount),
      })
      setMessage(`Transfer complete. Remaining balance: ₹${result.senderBalance}`)
      setTransferOpen(false)
      setConfirmTransferOpen(false)
      setWallet(await getWallet(user.id))
      setLedger(await getLedger(user.id, user.role === 'Admin'))
    } catch (error: any) {
      setMessage(error.response?.data?.message ?? 'Unable to start transfer')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleLogout() {
    await logout()
    onLogout()
  }

  async function openRefund() {
    setRefundCandidates(await getRefundCandidates())
    setRefundReferenceId('')
    setRefundAmount('')
    setRefundReason('')
    setCustomRefundReason('')
    setMessage('')
    setRefundOpen(true)
  }

  async function submitRefund(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setMessage('')
    try {
      await createRefundRequest({
        transferReferenceId: refundReferenceId,
        amount: Number(refundAmount),
        reason: refundReason,
        customReason: refundReason === 'Other' ? customRefundReason : undefined,
      })
      setRefundOpen(false)
      setRefundRequests(
        user.role === 'Admin'
          ? await getAdminRefundRequests()
          : await getUserRefundRequests(),
      )
    } catch (error: any) {
      setMessage(error.response?.data?.message ?? 'Unable to submit refund request')
    } finally {
      setSubmitting(false)
    }
  }

  async function decideRefund(refundId: string, decision: 'approved' | 'rejected') {
    try {
      if (decision === 'approved') {
        await approveRefund(refundId)
      } else {
        await rejectRefund(refundId)
      }
      setRefundRequests(await getAdminRefundRequests())
      await loadData()
    } catch (error: any) {
      setMessage(error.response?.data?.message ?? 'Unable to update refund request')
    }
  }

  return (
    <main className="flowpay dashboard-page">
      <section className="dashboard-shell">
        <header className="bank-header">
          <div className="dashboard-brand"><div className="brand-mark small">F</div><span>FlowPay</span></div>
          <nav className="bank-nav" aria-label="Dashboard">
            {user.role !== 'Admin' && (
              <>
                <button type="button" className="header-action" onClick={openAdd}>Add money</button>
                <button type="button" className="header-action" onClick={openTransfer}>Transfer</button>
                <button type="button" className="header-action subtle" onClick={openRefund}>Refund</button>
              </>
            )}
          </nav>
          <div className="analytics-profile">
            <button
              type="button"
              className="profile-trigger"
              aria-expanded={profileOpen}
              onClick={() => setProfileOpen((open) => !open)}
            >
              <div className="profile-avatar">{user.name.charAt(0).toUpperCase()}</div>
              <div><strong>{user.name}</strong><span>{user.role}</span></div>
              <span aria-hidden="true">⌄</span>
            </button>
            {profileOpen && (
              <div className="profile-dropdown">
                <button type="button" onClick={handleLogout}>Logout</button>
              </div>
            )}
          </div>
        </header>

        <div className="bank-dashboard">
          <section className="bank-summary" id="overview">
            <article><span className="summary-icon">₹</span><div><small>Available balance</small><strong>₹{wallet?.balance ?? '0.00'}</strong></div></article>
            <article><span className="summary-icon">↗</span><div><small>Ledger entries</small><strong>{ledger.length}</strong></div></article>
            <article><span className="summary-icon">↩</span><div><small>Refund requests</small><strong>{refundRequests.length}</strong></div></article>
            <article><span className="summary-icon">✓</span><div><small>Status</small><strong>{wallet?.status ?? 'Active'}</strong></div></article>
          </section>

          <section className="bank-content-grid">
            <div className="bank-ledger" id="ledger">
              <div className="section-heading">
                <div><p className="eyebrow">Activity</p><h2>Wallet ledger</h2></div>
                <span className="history-count">{ledger.length} entries</span>
              </div>
              <div className="activity-tabs">
                <button type="button" className={ledgerFilter === 'all' ? 'active' : ''} onClick={() => setLedgerFilter('all')}>All</button>
                <button type="button" className={ledgerFilter === 'deposit' ? 'active' : ''} onClick={() => setLedgerFilter('deposit')}>Deposits</button>
                <button type="button" className={ledgerFilter === 'transfer' ? 'active' : ''} onClick={() => setLedgerFilter('transfer')}>Transfers</button>
                <button type="button" className={ledgerFilter  === 'refund' ? 'active' : ''} onClick={() => setLedgerFilter('refund')}>Refunds</button>
              </div>

              <div className="ledger-controls">
                <input
                  type="search"
                  placeholder="Search ledger"
                  value={ledgerSearch}
                  onChange={(event) => {
                    setLedgerSearch(event.target.value)
                    setLedgerPage(1)
                  }}
                />
              </div>

            {(() => {
              const filteredLedger = ledger.filter((entry) => {
                const matchesFilter = ledgerFilter === 'all' || entry.referenceType === ledgerFilter
                const search = ledgerSearch.trim().toLowerCase()
                const matchesSearch = !search || [
                  entry.referenceType,
                  entry.entryType,
                  entry.amount,
                  entry.balanceBefore,
                  entry.balanceAfter,
                  entry.referenceId,
                  entry.counterpartName ?? '',
                ].some((value) => value.toLowerCase().includes(search))
                return matchesFilter && matchesSearch
              })
              const totalPages = Math.max(1, Math.ceil(filteredLedger.length / ledgerPageSize))
              const safePage = Math.min(ledgerPage, totalPages)
              const pagedLedger = filteredLedger.slice(
                (safePage - 1) * ledgerPageSize,
                safePage * ledgerPageSize,
              )

              return filteredLedger.length === 0 ? (
                <div className="empty-history"><strong>No ledger entries yet</strong><span>Deposits and transfers will appear here.</span></div>
              ) : (
                <>
                  <div className="history-table-wrap">
                    <table className="history-table ledger-table">
                      <thead><tr><th>Date</th><th>Type</th><th>Counterparty</th><th>Reference</th><th>Before</th><th>Amount</th><th>After</th></tr></thead>
                      <tbody>{pagedLedger.map((entry) => (
                        <tr key={entry.id}>
                          <td>{new Date(entry.createdAt).toLocaleDateString()}</td>
                          <td><span className={`transfer-type ${entry.entryType === 'credit' ? 'incoming' : 'outgoing'}`}>{entry.entryType}</span></td>
                          <td>{entry.counterpartName ?? '-'}</td>
                          <td>{entry.referenceType}</td>
                          <td>₹{entry.balanceBefore}</td>
                          <td className={entry.entryType === 'credit' ? 'amount-incoming' : 'amount-outgoing'}>{entry.entryType === 'credit' ? '+' : '-'}₹{entry.amount}</td>
                          <td>₹{entry.balanceAfter}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                  <div className="ledger-pagination">
                    <button type="button" disabled={safePage === 1} onClick={() => setLedgerPage(safePage - 1)}>Previous</button>
                    <span>Page {safePage} of {totalPages}</span>
                    <button type="button" disabled={safePage === totalPages} onClick={() => setLedgerPage(safePage + 1)}>Next</button>
                  </div>
                </>
              )
            })()}
            </div>

            <aside className="bank-refunds" id="refunds">
              <div className="section-heading">
                <div><p className="eyebrow">Refunds</p><h2>{user.role === 'Admin' ? 'Review requests' : 'My requests'}</h2></div>
              </div>
              {refundRequests.length === 0 ? (
                <div className="empty-history compact"><strong>No refund requests</strong></div>
              ) : (
                <div className="refund-list">
                  {refundRequests.slice(0, 5).map((refund) => (
                    <article className="refund-card" key={refund.id}>
                      <div className="refund-main">
                        <span className={`status-chip refund-status ${refund.status}`}>{refund.status}</span>
                        <strong>₹{refund.amount}</strong>
                        <span>{refund.reason === 'Other' ? refund.customReason : refund.reason}</span>
                      </div>
                      {user.role === 'Admin' && refund.status === 'pending' && (
                        <div className="refund-actions">
                          <button type="button" className="reject-button" onClick={() => decideRefund(refund.id, 'rejected')}>Reject</button>
                          <button type="button" className="approve-button" onClick={() => decideRefund(refund.id, 'approved')}>Approve</button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </aside>
          </section>
        </div>
      </section>

      {addOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setAddOpen(false)}>
          <section className="modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" aria-label="Close" onClick={() => setAddOpen(false)}>x</button>
            <h2>Add money</h2>
            <form onSubmit={submitAdd}>
              <label>Amount (INR)<input type="number" min="50" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required /></label>
              {message && <p className="form-message">{message}</p>}
              <button type="submit" className="submit-account" disabled={submitting}>{submitting ? 'Opening payment' : 'Continue to payment'}</button>
            </form>
          </section>
        </div>
      )}

      {transferOpen && wallet && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setTransferOpen(false)}>
          <section className="modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" aria-label="Close" onClick={() => setTransferOpen(false)}>x</button>
            <h2>Transfer money</h2>
            <div className="transfer-summary">
              <div><span>Available balance</span><strong>₹{wallet.balance}</strong></div>
              <div><span>Remaining balance</span><strong>₹{Math.max(0, Number(wallet.balance) - (Number(amount) || 0)).toFixed(2)}</strong></div>
            </div>
            <form onSubmit={submitTransfer}>
              <label>Recipient email<input type="email" value={recipientEmail} onChange={(event) => setRecipientEmail(event.target.value)} required /></label>
              <label>Amount (INR)<input type="number" min="1" step="0.01" max={wallet.balance} value={amount} onChange={(event) => setAmount(event.target.value)} required /></label>
              {message && <p className="form-message">{message}</p>}
              <button type="submit" className="submit-account" disabled={submitting}>Continue</button>
            </form>
          </section>
        </div>
      )}

      {confirmTransferOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setConfirmTransferOpen(false)}>
          <section className="modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" aria-label="Close" onClick={() => setConfirmTransferOpen(false)}>x</button>
            <h2>Confirm transfer</h2>
            <dl className="confirm-details">
              <div><dt>Recipient</dt><dd>{recipientEmail}</dd></div>
              <div><dt>Amount</dt><dd>₹{Number(amount).toFixed(2)}</dd></div>
              <div><dt>Available balance</dt><dd>₹{wallet?.balance}</dd></div>
              <div><dt>Remaining balance</dt><dd>₹{Math.max(0, Number(wallet?.balance ?? 0) - Number(amount)).toFixed(2)}</dd></div>
            </dl>
            {message && <p className="form-message">{message}</p>}
            <div className="confirm-actions">
              <button type="button" className="reject-button" onClick={() => setConfirmTransferOpen(false)}>Cancel</button>
              <button type="button" className="approve-button" disabled={submitting} onClick={confirmTransfer}>
                {submitting ? 'Transferring' : 'Confirm transfer'}
              </button>
            </div>
          </section>
        </div>
      )}

      {refundOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setRefundOpen(false)}>
          <section className="modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" aria-label="Close" onClick={() => setRefundOpen(false)}>x</button>
            <h2>Request refund</h2>
            <form onSubmit={submitRefund}>
              <label>
                Transfer
                <select
                  value={refundReferenceId}
                  onChange={(event) => {
                    const candidate = refundCandidates.find((entry) => entry.referenceId === event.target.value)
                    setRefundReferenceId(event.target.value)
                    setRefundAmount(candidate?.amount ?? '')
                  }}
                  required
                >
                  <option value="">Select a transfer</option>
                  {refundCandidates.map((candidate) => (
                    <option key={candidate.referenceId} value={candidate.referenceId}>
                      ₹{candidate.amount} - {candidate.counterpartName ?? 'Transfer'} - {new Date(candidate.createdAt).toLocaleDateString()}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Refund amount
                <input type="number" min="0.01" step="0.01" value={refundAmount} onChange={(event) => setRefundAmount(event.target.value)} required />
              </label>
              <label>
                Reason
                <select value={refundReason} onChange={(event) => setRefundReason(event.target.value)} required>
                  <option value="">Select reason</option>
                  <option value="Sent to wrong account">Sent to wrong account</option>
                  <option value="Duplicate payment">Duplicate payment</option>
                  <option value="Requested by recipient">Requested by recipient</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              {refundReason === 'Other' && (
                <label>
                  Please explain
                  <textarea value={customRefundReason} onChange={(event) => setCustomRefundReason(event.target.value)} maxLength={500} required />
                </label>
              )}
              {message && <p className="form-message">{message}</p>}
              <button type="submit" className="submit-account" disabled={submitting}>
                {submitting ? 'Submitting' : 'Submit refund request'}
              </button>
            </form>
          </section>
        </div>
      )}

      {selectedWallet && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setSelectedWallet(null)}>
          <section className="modal wallet-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" aria-label="Close" onClick={() => setSelectedWallet(null)}>x</button>
            <h2>Wallet details</h2>
            <dl><div><dt>Wallet ID</dt><dd>{selectedWallet.id}</dd></div><div><dt>User ID</dt><dd>{selectedWallet.userId}</dd></div><div><dt>Balance</dt><dd>{selectedWallet.balance} {selectedWallet.currency}</dd></div><div><dt>Status</dt><dd>{selectedWallet.status}</dd></div></dl>
          </section>
        </div>
      )}
    </main>
  )
}
