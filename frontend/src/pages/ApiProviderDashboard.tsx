import { useState, useEffect } from 'react'
import { User, StartupWithWallet, Authorization } from '../types'
import * as api from '../api'

interface Props {
  user: User
}

interface StartupCredit {
  startup: StartupWithWallet
  credit: number
}

export default function ApiProviderDashboard({ user }: Props) {
  const [startupCredits, setStartupCredits] = useState<StartupCredit[]>([])
  const [authorizations, setAuthorizations] = useState<Authorization[]>([])
  const [loading, setLoading] = useState(true)
  const [chargeAmounts, setChargeAmounts] = useState<Record<number, string>>({})

  const loadData = async () => {
    try {
      // Get all startups to find those who have credit with this provider
      const startups = await api.getStartups()

      // For each startup, check if they have this provider and get the credit
      const creditsPromises = startups.map(async (startup) => {
        try {
          const providers = await api.getStartupApiProviders(startup.id)
          const thisProvider = providers.find((p) => p.id === user.id)
          if (thisProvider && thisProvider.credit > 0) {
            return { startup, credit: thisProvider.credit }
          }
        } catch {
          // Ignore errors for individual startups
        }
        return null
      })

      const credits = (await Promise.all(creditsPromises)).filter(Boolean) as StartupCredit[]
      setStartupCredits(credits)

      // Get authorizations for this provider
      const auths = await api.getAuthorizations({ provider_id: user.id })
      setAuthorizations(auths)
    } catch (err) {
      console.error('Failed to load data:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleCharge = async (startupId: number) => {
    const amountStr = chargeAmounts[startupId]
    const amount = parseFloat(amountStr)
    if (!amountStr || isNaN(amount) || amount <= 0) {
      alert('Please enter a valid amount')
      return
    }
    try {
      await api.createAuthorization(startupId, user.id, amount)
      setChargeAmounts({ ...chargeAmounts, [startupId]: '' })
      loadData()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Charge failed')
    }
  }

  if (loading) return <div>Loading...</div>

  const totalCredits = startupCredits.reduce((sum, sc) => sum + sc.credit, 0)
  const pendingAuths = authorizations.filter((a) => a.status === 'pending')
  const settledAuths = authorizations.filter((a) => a.status === 'settled')
  const totalPending = pendingAuths.reduce((sum, a) => sum + a.amount, 0)
  const totalSettled = settledAuths.reduce((sum, a) => sum + a.amount, 0)

  return (
    <div>
      <h1>API Provider Dashboard</h1>

      {/* Summary */}
      <div className="card">
        <h2>Summary</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px', textAlign: 'center' }}>
          <div>
            <p style={{ fontSize: '24px', fontWeight: 'bold', color: '#4CAF50' }}>
              ${totalCredits.toFixed(2)}
            </p>
            <p style={{ color: '#666' }}>Available Credits</p>
          </div>
          <div>
            <p style={{ fontSize: '24px', fontWeight: 'bold', color: '#ff9800' }}>
              ${totalPending.toFixed(2)}
            </p>
            <p style={{ color: '#666' }}>Pending Settlement</p>
          </div>
          <div>
            <p style={{ fontSize: '24px', fontWeight: 'bold', color: '#2196F3' }}>
              ${totalSettled.toFixed(2)}
            </p>
            <p style={{ color: '#666' }}>Total Received</p>
          </div>
        </div>
      </div>

      {/* Startup Credits */}
      <div className="card">
        <h2>Startup Credits</h2>
        <p style={{ color: '#666', marginBottom: 15 }}>
          Credits available from each startup. Use "Charge" to initiate a JIT authorization.
        </p>
        {startupCredits.length === 0 ? (
          <p>No startup has purchased credits from you yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Startup</th>
                <th>Available Credit</th>
                <th>Charge</th>
              </tr>
            </thead>
            <tbody>
              {startupCredits.map((sc) => (
                <tr key={sc.startup.id}>
                  <td><strong>{sc.startup.username}</strong></td>
                  <td>${sc.credit.toFixed(2)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input
                        type="number"
                        placeholder="Amount"
                        value={chargeAmounts[sc.startup.id] || ''}
                        onChange={(e) => setChargeAmounts({
                          ...chargeAmounts,
                          [sc.startup.id]: e.target.value
                        })}
                        style={{ width: 80 }}
                        min="0"
                        step="0.01"
                      />
                      <button
                        className="btn btn-primary"
                        onClick={() => handleCharge(sc.startup.id)}
                      >
                        Charge
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Authorization History */}
      <div className="card">
        <h2>Authorization History</h2>
        {authorizations.length === 0 ? (
          <p>No authorizations yet</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Startup</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Created</th>
                <th>Settled</th>
              </tr>
            </thead>
            <tbody>
              {authorizations.map((auth) => (
                <tr key={auth.id}>
                  <td>{auth.id}</td>
                  <td><strong>{auth.startup_name}</strong></td>
                  <td>${auth.amount.toFixed(2)}</td>
                  <td>
                    <span className={`status-${auth.status}`}>{auth.status}</span>
                  </td>
                  <td>{new Date(auth.created_at).toLocaleString()}</td>
                  <td>{auth.settled_at ? new Date(auth.settled_at).toLocaleString() : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
