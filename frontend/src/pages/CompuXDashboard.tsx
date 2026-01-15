import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { StartupWithWallet, Prepayment, Authorization, CompuXAccount } from '../types'
import * as api from '../api'

export default function CompuXDashboard() {
  const [startups, setStartups] = useState<StartupWithWallet[]>([])
  const [compuXBalance, setCompuXBalance] = useState<CompuXAccount | null>(null)
  const [prepayments, setPrepayments] = useState<Prepayment[]>([])
  const [authorizations, setAuthorizations] = useState<Authorization[]>([])
  const [loading, setLoading] = useState(true)

  const loadData = async () => {
    try {
      const [startupsData, balanceData, prepaymentsData, authorizationsData] = await Promise.all([
        api.getStartups(),
        api.getCompuXBalance(),
        api.getCompuXPrepayments(),
        api.getCompuXAuthorizations(),
      ])
      setStartups(startupsData)
      setCompuXBalance(balanceData)
      setPrepayments(prepaymentsData)
      setAuthorizations(authorizationsData)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleSettle = async (authId: number) => {
    try {
      await api.settleAuthorization(authId)
      loadData()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Settlement failed')
    }
  }

  if (loading) return <div>Loading...</div>

  const pendingAuthorizations = authorizations.filter((a) => a.status === 'pending')
  const settledAuthorizations = authorizations.filter((a) => a.status === 'settled')
  const totalPrepayments = prepayments.reduce((sum, p) => sum + p.amount, 0)
  const totalSettled = settledAuthorizations.reduce((sum, a) => sum + a.amount, 0)

  return (
    <div>
      <h1>CompuX Dashboard</h1>

      {/* PGFS Balance Summary */}
      <div className="card">
        <h2>PGFS Account Summary</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px', textAlign: 'center' }}>
          <div>
            <p style={{ fontSize: '24px', fontWeight: 'bold', color: '#4CAF50' }}>
              ${compuXBalance?.balance.toFixed(2) || '0.00'}
            </p>
            <p style={{ color: '#666' }}>Current Balance</p>
          </div>
          <div>
            <p style={{ fontSize: '24px', fontWeight: 'bold', color: '#2196F3' }}>
              ${totalPrepayments.toFixed(2)}
            </p>
            <p style={{ color: '#666' }}>Total Prepayments</p>
          </div>
          <div>
            <p style={{ fontSize: '24px', fontWeight: 'bold', color: '#ff9800' }}>
              ${totalSettled.toFixed(2)}
            </p>
            <p style={{ color: '#666' }}>Total Settled</p>
          </div>
        </div>
      </div>

      {/* Pending Authorizations */}
      <div className="card">
        <h2>Pending Authorizations ({pendingAuthorizations.length})</h2>
        {pendingAuthorizations.length === 0 ? (
          <p>No pending authorizations</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Startup</th>
                <th>Provider</th>
                <th>Amount</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pendingAuthorizations.map((auth) => (
                <tr key={auth.id}>
                  <td>{auth.id}</td>
                  <td><strong>{auth.startup_name}</strong></td>
                  <td>{auth.provider_name}</td>
                  <td>${auth.amount.toFixed(2)}</td>
                  <td>{new Date(auth.created_at).toLocaleString()}</td>
                  <td>
                    <button
                      className="btn btn-primary"
                      onClick={() => handleSettle(auth.id)}
                    >
                      Settle
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Startup List */}
      <div className="card">
        <h2>Startup List</h2>
        {startups.length === 0 ? (
          <p>No startups registered</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Username</th>
                <th>Wallet Status</th>
                <th>Credit Balance</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {startups.map((startup) => (
                <tr key={startup.id}>
                  <td>{startup.id}</td>
                  <td>{startup.username}</td>
                  <td>
                    {startup.wallet ? (
                      <span className={`status-${startup.wallet.status}`}>
                        {startup.wallet.status}
                      </span>
                    ) : (
                      <span style={{ color: '#999' }}>No wallet</span>
                    )}
                  </td>
                  <td>
                    {startup.wallet ? `$${startup.wallet.balance.toFixed(2)}` : '-'}
                  </td>
                  <td>
                    <Link to={`/compux/startup/${startup.id}`}>
                      <button className="btn btn-primary">View</button>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Prepayments History */}
      <div className="card">
        <h2>Prepayments History</h2>
        {prepayments.length === 0 ? (
          <p>No prepayments yet</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Startup</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {prepayments.map((p) => (
                <tr key={p.id}>
                  <td>{p.id}</td>
                  <td><strong>{p.startup_name}</strong></td>
                  <td>${p.amount.toFixed(2)}</td>
                  <td>
                    <span className={`status-${p.status}`}>{p.status}</span>
                  </td>
                  <td>{new Date(p.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* All Authorizations History */}
      <div className="card">
        <h2>All Authorizations</h2>
        {authorizations.length === 0 ? (
          <p>No authorizations yet</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Flow</th>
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
                  <td>
                    <strong>{auth.startup_name}</strong> → <strong>{auth.provider_name}</strong>
                  </td>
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
