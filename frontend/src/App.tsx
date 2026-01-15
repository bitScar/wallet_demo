import { useState } from 'react'
import { Routes, Route, Link, Navigate } from 'react-router-dom'
import { User } from './types'
import Login from './pages/Login'
import CompuXDashboard from './pages/CompuXDashboard'
import StartupDetail from './pages/StartupDetail'
import StartupDashboard from './pages/StartupDashboard'
import ApiProviderDashboard from './pages/ApiProviderDashboard'

function App() {
  const [user, setUser] = useState<User | null>(null)

  if (!user) {
    return <Login onLogin={setUser} />
  }

  return (
    <div>
      <nav className="nav">
        <Link to="/">Home</Link>
        {user.role === 'admin' && <Link to="/compux">CompuX Dashboard</Link>}
        {user.role === 'startup' && <Link to="/startup">My Wallet</Link>}
        {user.role === 'api_provider' && <Link to="/provider">Provider Dashboard</Link>}
        <span style={{ float: 'right', color: '#aaa' }}>
          Logged in as: {user.username} ({user.role})
          <button
            className="btn"
            style={{ marginLeft: 10 }}
            onClick={() => setUser(null)}
          >
            Logout
          </button>
        </span>
      </nav>

      <div className="container">
        <Routes>
          <Route path="/" element={
            <div className="card">
              <h1>Welcome, {user.username}!</h1>
              <p>Role: {user.role}</p>
            </div>
          } />

          {user.role === 'admin' && (
            <>
              <Route path="/compux" element={<CompuXDashboard />} />
              <Route path="/compux/startup/:id" element={<StartupDetail />} />
            </>
          )}

          {user.role === 'startup' && (
            <Route path="/startup" element={<StartupDashboard user={user} />} />
          )}

          {user.role === 'api_provider' && (
            <Route path="/provider" element={<ApiProviderDashboard user={user} />} />
          )}

          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </div>
    </div>
  )
}

export default App
