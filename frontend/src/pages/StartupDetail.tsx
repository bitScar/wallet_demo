import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { StartupWithWallet, Transaction, User, StartupApiProvider } from '../types'
import * as api from '../api'

export default function StartupDetail() {
  const { id } = useParams<{ id: string }>()
  const [startup, setStartup] = useState<StartupWithWallet | null>(null)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [allProviders, setAllProviders] = useState<User[]>([])
  const [assignedProviders, setAssignedProviders] = useState<StartupApiProvider[]>([])
  const [loading, setLoading] = useState(true)

  const loadData = async () => {
    if (!id) return
    try {
      const [startupData, providersData] = await Promise.all([
        api.getStartup(parseInt(id)),
        api.getApiProviders(),
      ])
      setStartup(startupData)
      setAllProviders(providersData)

      // 加载已分配的 API Provider
      const assignedData = await api.getStartupApiProviders(parseInt(id))
      setAssignedProviders(assignedData)

      if (startupData.wallet) {
        const txns = await api.getTransactions(startupData.wallet.id)
        setTransactions(txns)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [id])

  const handleCreateWallet = async () => {
    if (!startup) return
    try {
      await api.createWallet(startup.id)
      loadData()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed')
    }
  }

  const handleFreeze = async () => {
    if (!startup?.wallet) return
    try {
      await api.freezeWallet(startup.wallet.id)
      loadData()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed')
    }
  }

  const handleUnfreeze = async () => {
    if (!startup?.wallet) return
    try {
      await api.unfreezeWallet(startup.wallet.id)
      loadData()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed')
    }
  }

  const handleDelete = async () => {
    if (!startup?.wallet) return
    if (!confirm('Are you sure you want to delete this wallet?')) return
    try {
      await api.deleteWallet(startup.wallet.id)
      loadData()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed')
    }
  }

  const handleAddProvider = async (providerId: number) => {
    if (!startup) return
    try {
      await api.addStartupApiProvider(startup.id, providerId)
      loadData()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed')
    }
  }

  const handleRemoveProvider = async (providerId: number) => {
    if (!startup) return
    if (!confirm('Remove this API Provider?')) return
    try {
      await api.removeStartupApiProvider(startup.id, providerId)
      loadData()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed')
    }
  }

  const handleRefund = async (providerId: number, credit: number) => {
    if (!startup) return
    const amountStr = prompt(`Refund amount (max: $${credit.toFixed(2)}):`, credit.toFixed(2))
    if (!amountStr) return
    const amount = parseFloat(amountStr)
    if (isNaN(amount) || amount <= 0 || amount > credit) {
      alert('Invalid amount')
      return
    }
    try {
      await api.refundApiCredit(startup.id, providerId, amount)
      loadData()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed')
    }
  }

  if (loading) return <div>Loading...</div>
  if (!startup) return <div>Startup not found</div>

  // 未分配的 Provider
  const availableProviders = allProviders.filter(
    (p) => !assignedProviders.some((ap) => ap.id === p.id)
  )

  return (
    <div>
      <Link to="/compux" className="back-link">&larr; Back to Dashboard</Link>

      <h1>Startup: {startup.username}</h1>

      <div className="card">
        <h2>Wallet Management</h2>

        {startup.wallet ? (
          <div>
            <p>
              <strong>Credit Balance:</strong>{' '}
              <span className="balance">${startup.wallet.balance.toFixed(2)}</span>
            </p>
            <p>
              <strong>Status:</strong>{' '}
              <span className={`status-${startup.wallet.status}`}>
                {startup.wallet.status}
              </span>
            </p>
            <p>
              <strong>Created:</strong>{' '}
              {new Date(startup.wallet.created_at).toLocaleString()}
            </p>

            <div style={{ marginTop: 20 }}>
              {startup.wallet.status === 'active' ? (
                <button className="btn btn-warning" onClick={handleFreeze}>
                  Freeze Wallet
                </button>
              ) : (
                <button className="btn btn-success" onClick={handleUnfreeze}>
                  Unfreeze Wallet
                </button>
              )}
              <button className="btn btn-danger" onClick={handleDelete}>
                Delete Wallet
              </button>
            </div>
          </div>
        ) : (
          <div>
            <p>This startup has no wallet.</p>
            <button className="btn btn-primary" onClick={handleCreateWallet}>
              Create Wallet
            </button>
          </div>
        )}
      </div>

      {/* API Provider Management */}
      <div className="card">
        <h2>API Providers</h2>

        {/* 已分配的 Provider */}
        <h3 style={{ fontSize: 16, marginBottom: 10 }}>Assigned Providers</h3>
        {assignedProviders.length === 0 ? (
          <p style={{ color: '#999' }}>No API providers assigned</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Provider</th>
                <th>Credit</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {assignedProviders.map((provider) => (
                <tr key={provider.id}>
                  <td><strong>{provider.username}</strong></td>
                  <td>${provider.credit.toFixed(2)}</td>
                  <td style={{ display: 'flex', gap: 8 }}>
                    {provider.credit > 0 && (
                      <button
                        className="btn btn-warning"
                        onClick={() => handleRefund(provider.id, provider.credit)}
                      >
                        Refund
                      </button>
                    )}
                    <button
                      className="btn btn-danger"
                      onClick={() => handleRemoveProvider(provider.id)}
                      disabled={provider.credit > 0}
                      title={provider.credit > 0 ? 'Refund credit first' : 'Remove provider'}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {/* 添加新 Provider */}
        {availableProviders.length > 0 && (
          <div style={{ marginTop: 20 }}>
            <h3 style={{ fontSize: 16, marginBottom: 10 }}>Add Provider</h3>
            <select
              onChange={(e) => {
                if (e.target.value) {
                  handleAddProvider(parseInt(e.target.value))
                  e.target.value = ''
                }
              }}
              defaultValue=""
            >
              <option value="">Select API Provider...</option>
              {availableProviders.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.username}
                </option>
              ))}
            </select>
          </div>
        )}

        {allProviders.length === 0 && (
          <p style={{ color: '#999' }}>No API providers registered in system</p>
        )}
      </div>

      {/* Transaction History */}
      {startup.wallet && (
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
                    <td style={{ color: '#28a745' }}>+${tx.amount.toFixed(2)}</td>
                    <td>{new Date(tx.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
