import { useState, useEffect } from 'react'
import { User, Wallet, Transaction, StartupApiProvider, Prepayment } from '../types'
import * as api from '../api'

interface Props {
  user: User
}

export default function StartupDashboard({ user }: Props) {
  const [wallet, setWallet] = useState<Wallet | null>(null)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [apiProviders, setApiProviders] = useState<StartupApiProvider[]>([])
  const [prepayments, setPrepayments] = useState<Prepayment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [purchaseAmounts, setPurchaseAmounts] = useState<Record<number, string>>({})
  const [prepayAmount, setPrepayAmount] = useState('')

  const loadData = async () => {
    try {
      const walletData = await api.getUserWallet(user.id)
      setWallet(walletData)

      const txns = await api.getTransactions(walletData.id)
      setTransactions(txns)
    } catch (err) {
      if (err instanceof Error && err.message.includes('not found')) {
        setWallet(null)
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load')
      }
    }

    // Load API Provider list
    try {
      const providers = await api.getStartupApiProviders(user.id)
      setApiProviders(providers)
    } catch (err) {
      console.error('Failed to load API providers:', err)
    }

    // Load prepayments
    try {
      const preps = await api.getPrepayments(user.id)
      setPrepayments(preps)
    } catch (err) {
      console.error('Failed to load prepayments:', err)
    }

    setLoading(false)
  }

  useEffect(() => {
    loadData()
  }, [])

  const handlePrepay = async (e: React.FormEvent) => {
    e.preventDefault()
    const amount = parseFloat(prepayAmount)
    if (isNaN(amount) || amount <= 0) {
      alert('Please enter a valid amount')
      return
    }
    try {
      await api.createPrepayment(user.id, amount)
      setPrepayAmount('')
      loadData()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Prepayment failed')
    }
  }

  const handlePurchase = async (providerId: number) => {
    const amountStr = purchaseAmounts[providerId]
    const amount = parseFloat(amountStr)
    if (!amountStr || isNaN(amount) || amount <= 0) {
      alert('Please enter a valid amount')
      return
    }
    try {
      await api.purchaseApiCredit(user.id, providerId, amount)
      setPurchaseAmounts({ ...purchaseAmounts, [providerId]: '' })
      loadData()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Purchase failed')
    }
  }

  if (loading) return <div>Loading...</div>
  if (error) return <div style={{ color: 'red' }}>{error}</div>

  const totalPrepaid = prepayments.reduce((sum, p) => sum + p.amount, 0)

  return (
    <div>
      <h1>My Wallet</h1>

      <div className="card">
        {wallet ? (
          <div>
            <p><strong>Status:</strong>{' '}
              <span className={`status-${wallet.status}`}>
                {wallet.status}
              </span>
            </p>
            <p style={{ marginTop: 20 }}>
              <strong>Credit Balance:</strong>
            </p>
            <p className="balance">${wallet.balance.toFixed(2)}</p>

            {wallet.status === 'frozen' && (
              <p style={{ color: '#dc3545', marginTop: 20 }}>
                Your wallet is currently frozen. Please contact CompuX admin.
              </p>
            )}
          </div>
        ) : (
          <div>
            <p>You don't have a wallet yet.</p>
            <p>Please contact CompuX admin to create one for you.</p>
          </div>
        )}
      </div>

      {/* Prepay Section */}
      {wallet && wallet.status === 'active' && (
        <div className="card">
          <h2>Prepay to CompuX</h2>
          <p style={{ color: '#666', marginBottom: 15 }}>
            Add credits to your wallet by prepaying to CompuX PGFS.
          </p>
          <form onSubmit={handlePrepay} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <input
              type="number"
              placeholder="Amount"
              value={prepayAmount}
              onChange={(e) => setPrepayAmount(e.target.value)}
              min="0"
              step="0.01"
              required
              style={{ width: 150 }}
            />
            <button type="submit" className="btn btn-primary">
              Prepay
            </button>
          </form>
          <p style={{ marginTop: 10, color: '#666' }}>
            Total Prepaid: <strong>${totalPrepaid.toFixed(2)}</strong>
          </p>
        </div>
      )}

      {wallet && (
        <div className="card">
          <h2>Transaction History</h2>
          {transactions.length === 0 ? (
            <p>No transactions yet</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Type</th>
                  <th>Amount</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td>{tx.id}</td>
                    <td>{tx.type.replace('_', ' ')}</td>
                    <td style={{ color: tx.to_wallet_id === wallet.id ? '#28a745' : '#dc3545' }}>
                      {tx.to_wallet_id === wallet.id ? '+' : '-'}${tx.amount.toFixed(2)}
                    </td>
                    <td>{new Date(tx.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div className="card">
        <h2>My API Providers</h2>
        {apiProviders.length === 0 ? (
          <p>No API providers assigned yet. Please contact CompuX admin.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Provider Name</th>
                <th>Credit</th>
                <th>Purchase</th>
              </tr>
            </thead>
            <tbody>
              {apiProviders.map((provider) => (
                <tr key={provider.id}>
                  <td><strong>{provider.username}</strong></td>
                  <td>${provider.credit.toFixed(2)}</td>
                  <td>
                    {wallet && wallet.status === 'active' ? (
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <input
                          type="number"
                          placeholder="Amount"
                          value={purchaseAmounts[provider.id] || ''}
                          onChange={(e) => setPurchaseAmounts({
                            ...purchaseAmounts,
                            [provider.id]: e.target.value
                          })}
                          style={{ width: 80 }}
                          min="0"
                          step="0.01"
                        />
                        <button
                          className="btn btn-primary"
                          onClick={() => handlePurchase(provider.id)}
                        >
                          Buy
                        </button>
                      </div>
                    ) : (
                      <span style={{ color: '#999' }}>-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
