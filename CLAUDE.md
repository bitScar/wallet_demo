# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A Closed Loop Payment System demo simulating a four-role fund transfer workflow: Lender → CompuX (admin) → Startup wallets → API Provider.

## Development Commands

### Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt
python main.py
# Runs on http://localhost:8000
```

### Frontend (React/Vite)
```bash
cd frontend
npm install
npm run dev
# Runs on http://localhost:5173, proxies /api to backend
```

### Database Management
```bash
cd backend
python seed.py           # Reset DB and seed test data (recommended)
python seed.py reset     # Only reset DB (clear all data)
python seed.py seed      # Only seed test data (no clear)
```

### Test Accounts (password: 123)
- `compux` - Admin (CompuX Dashboard)
- `lender1` - Lender
- `startup1` - Startup with wallet
- `startup2` - Startup without wallet
- `api_provider1` - API Provider

## Architecture

### Four-Role System
```
Lender ──[$]──► CompuX ──[$]──► API Provider
                  │
                  │ allocate funding
                  ▼
               Startup (wallet)
```

- **CompuX (admin)**: Manages platform, creates/freezes wallets, allocates funding to startups
- **Startup**: Has wallet, views balance and transactions
- **Lender**: Sends funding to CompuX (pending state until allocated)
- **API Provider**: Receives payments from CompuX

### Backend Structure (`backend/`)
- `main.py` - FastAPI app with all API endpoints under `/api/`
- `database.py` - SQLAlchemy models (User, Wallet, Funding, Transaction)
- `schemas.py` - Pydantic request/response schemas
- `seed.py` - Test data initialization

### Frontend Structure (`frontend/src/`)
- `App.tsx` - Router and auth state, role-based navigation
- `api.ts` - API client functions
- `types.ts` - TypeScript interfaces matching backend schemas
- `pages/` - Role-specific dashboards (CompuXDashboard, LenderDashboard, StartupDashboard, StartupDetail)

### Data Models
- **User**: username, password_hash, role (admin/startup/lender/api_provider)
- **Wallet**: user_id, balance, status (active/frozen) - one per startup
- **Funding**: lender_id, amount, status (pending/allocated), allocated_to - 1:1 with startup, cannot be split
- **Transaction**: from_wallet_id, to_wallet_id, amount, type (funding_allocated/payment/refund)

## Code Patterns

### Enum Handling
Backend uses separate enum definitions in `database.py` and `schemas.py`. In `main.py`:
- Use `DBUserRole`, `DBWalletStatus`, etc. (from database.py) for database operations
- Use `UserRole`, `WalletStatus`, etc. (from schemas.py) for API parameter validation
