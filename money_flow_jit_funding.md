# Money Flow & JIT Funding Architecture

**Status**: Design document | **Last Updated**: 2026-01-11

**Context**: End-to-end money flow for CompuV's card-based compute credit delivery, with focus on JIT (Just-In-Time) funding mechanics.

**Related**: [fund_custodian.md](fund_custodian.md) | [learn_debit_rails.md](learn_debit_rails.md) | [single_or_multicards.md](single_or_multicards.md)

---

## Overview: Where the Money Goes

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           MONEY FLOW OVERVIEW                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   STARTUP                    COMPUV                     CARD PROVIDER        │
│   ───────                    ──────                     ─────────────        │
│                                                                              │
│   ┌──────────┐    prepay     ┌──────────┐    fund      ┌──────────┐        │
│   │ Startup  │──────────────▶│ CompuV   │─────────────▶│ Marqeta  │        │
│   │ Bank     │    $500K      │ Account  │   $500K      │ Trust    │        │
│   └──────────┘               └──────────┘              └──────────┘        │
│                                   │                         │               │
│                                   │ <24-48hrs               │               │
│                                   ▼                         │               │
│                              ┌──────────┐                   │               │
│                              │ CompuV   │                   │               │
│                              │ Ledger   │◀──────────────────┘               │
│                              │ (track   │   balance updates                 │
│                              │ balances)│                                   │
│                              └──────────┘                                   │
│                                                                              │
│   COMPUTE PROVIDER           CARD NETWORK              SETTLEMENT            │
│   ────────────────           ────────────              ──────────            │
│                                                                              │
│   ┌──────────┐    charge     ┌──────────┐    auth      ┌──────────┐        │
│   │ OpenAI   │──────────────▶│ Visa/MC  │─────────────▶│ Marqeta  │        │
│   │ Billing  │    $10K       │ Network  │   request    │ (JIT     │        │
│   └──────────┘               └──────────┘              │ funding) │        │
│        │                                               └──────────┘        │
│        │                                                    │               │
│        │ rebate (net 30-60)                                │ settle        │
│        │ $2K                                               │ (T+1-3)       │
│        ▼                                                    ▼               │
│   ┌──────────┐                                         ┌──────────┐        │
│   │ CompuV   │◀────────────────────────────────────────│ CompuV   │        │
│   │ Revenue  │              rebate collected           │ Funding  │        │
│   └──────────┘                                         │ Account  │        │
│                                                        └──────────┘        │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Phase 1: Startup Prepayment

### The Flow

```
T+0: Startup initiates wire transfer
     └─▶ Startup's bank → CompuV's collection account

T+1-2: Wire settles
       └─▶ CompuV receives $500K

T+2: CompuV processes receipt
     ├─▶ Update startup's balance in ledger: +$500K
     ├─▶ Send confirmation email to startup
     └─▶ Transfer funds to card provider (see Phase 2)
```

### Prepayment Collection Options

| Method | Speed | Cost | Startup Effort |
|--------|-------|------|----------------|
| **Wire transfer** | 1-2 days | $25-50 | High (bank visit) |
| **ACH push** | 2-4 days | ~$0 | Medium (online banking) |
| **ACH pull** | 2-4 days | $0.50 | Low (one-time auth) |
| **Stripe invoice** | Instant | 2.9% | Low |

**Recommendation:** ACH for amounts >$50K (cost-effective), wire for urgency.

### Implementation

```javascript
// Prepayment receipt handler
async function handlePrepaymentReceived(payment) {
  const { startup_id, amount, method, reference } = payment;

  // 1. Verify payment (reconcile with bank)
  const verified = await reconcileWithBank(reference, amount);
  if (!verified) {
    await alertFinanceTeam('Unmatched payment', payment);
    return;
  }

  // 2. Update startup ledger
  await db.transaction(async (tx) => {
    // Credit startup's available balance
    await tx.query(`
      UPDATE startup_balances
      SET available_balance = available_balance + $1,
          total_prepaid = total_prepaid + $1
      WHERE startup_id = $2
    `, [amount, startup_id]);

    // Record the prepayment
    await tx.insert('prepayments', {
      startup_id,
      amount,
      method,
      reference,
      status: 'completed',
      received_at: new Date()
    });
  });

  // 3. Transfer to card provider funding account
  await transferToFundingAccount(amount);

  // 4. Notify startup
  await sendEmail({
    to: startup.email,
    template: 'prepayment_received',
    data: { amount, new_balance: startup.available_balance + amount }
  });
}
```

---

## Phase 2: Fund Transfer to Card Provider

### JIT Funding Model (Marqeta)

**What is JIT (Just-In-Time) Funding?**

Instead of pre-loading cards with fixed amounts, JIT funding loads the exact transaction amount at authorization time.

```
Traditional: Load $100K to card → Startup spends → Balance depletes
JIT:         Card has $0 → Authorization request → Load exact amount → Approve
```

**Why JIT matters for CompuV:**
1. **Cash efficiency**: Don't tie up capital in idle card balances
2. **Dynamic routing**: Load from correct provider account based on merchant
3. **Real-time control**: Approve/decline at transaction time

### Marqeta PGFS (Program Gateway Funding Source)

```
┌─────────────────────────────────────────────────────────────────┐
│                    MARQETA JIT FUNDING                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   1. CompuV pre-funds PGFS account                              │
│      └─▶ Wire/ACH $500K to Marqeta                              │
│                                                                  │
│   2. Authorization request arrives                               │
│      └─▶ Marqeta → CompuV webhook: "OpenAI wants $10K"          │
│                                                                  │
│   3. CompuV responds with JIT instruction                        │
│      └─▶ { "jit_funding": { "amount": 10000 } }                 │
│                                                                  │
│   4. Marqeta loads card and approves                            │
│      └─▶ PGFS balance: $500K → $490K                            │
│      └─▶ Card balance: $0 → $10K → $0 (spent)                   │
│                                                                  │
│   5. Settlement (T+1-3)                                          │
│      └─▶ Funds leave PGFS to settle with merchant               │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### PGFS Account Management

```javascript
// Monitor PGFS balance and top up as needed
async function managePGFSBalance() {
  const currentBalance = await marqeta.getPGFSBalance();
  const projectedSpend = await calculateProjectedSpend(7); // 7-day forecast
  const minimumBuffer = 100000; // $100K buffer

  const targetBalance = projectedSpend + minimumBuffer;

  if (currentBalance < targetBalance) {
    const topUpAmount = targetBalance - currentBalance;
    await initiateTopUp(topUpAmount);

    await alertFinanceTeam('PGFS top-up initiated', {
      currentBalance,
      targetBalance,
      topUpAmount
    });
  }
}

// Run daily
schedule.daily(managePGFSBalance);
```

### Pre-Funded Model (Stripe Issuing)

If using Stripe (no true JIT), use pre-funded card balances:

```
┌─────────────────────────────────────────────────────────────────┐
│                  STRIPE PRE-FUNDED MODEL                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   1. CompuV funds Stripe Issuing balance                        │
│      └─▶ Top up $500K to Issuing balance                        │
│                                                                  │
│   2. Create card with spending limit                             │
│      └─▶ Card limit: $100K (startup's provider allocation)      │
│                                                                  │
│   3. Authorization request arrives                               │
│      └─▶ Stripe checks: card limit && issuing balance           │
│      └─▶ CompuV webhook: approve/decline based on merchant      │
│                                                                  │
│   4. Spending limit acts as "balance"                            │
│      └─▶ Reduce limit after each transaction                    │
│      └─▶ Or use real-time authorization to track                │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Phase 3: Transaction Authorization

### The Critical Path (<100ms)

```
┌─────────────────────────────────────────────────────────────────┐
│             AUTHORIZATION FLOW (Must complete <100ms)            │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   T+0ms:    Webhook received from Marqeta                        │
│   T+5ms:    Parse and validate payload                           │
│   T+15ms:   Merchant lookup (is this OpenAI?)                    │
│   T+25ms:   Account lookup (which balance?)                      │
│   T+35ms:   Balance check (sufficient funds?)                    │
│   T+45ms:   Card permission check                                │
│   T+55ms:   Deduct balance (optimistic)                          │
│   T+65ms:   Log transaction                                      │
│   T+75ms:   Build response                                       │
│   T+85ms:   Return approval/decline                              │
│                                                                  │
│   BUFFER:   15ms for network latency                             │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Authorization Decision Tree

```javascript
async function authorize(webhook) {
  const startTime = Date.now();
  const { amount, card_token, merchant } = webhook;

  // 1. Merchant verification (15ms budget)
  const verifiedMerchant = await cache.getOrFetch(
    `merchant:${merchant.mid}`,
    () => db.query('SELECT * FROM verified_merchants WHERE merchant_id = $1', [merchant.mid]),
    TTL_1_HOUR
  );

  if (!verifiedMerchant) {
    return decline('MERCHANT_NOT_VERIFIED', { mid: merchant.mid });
  }

  // 2. Account lookup (10ms budget)
  const account = await cache.getOrFetch(
    `account:merchant:${merchant.mid}`,
    () => getAccountByMerchantId(merchant.mid),
    TTL_5_MIN
  );

  // 3. Card permission check (10ms budget)
  const card = await cache.getOrFetch(
    `card:${card_token}`,
    () => getCard(card_token),
    TTL_5_MIN
  );

  if (!canAccessAccount(card, account.id)) {
    return decline('CARD_NOT_AUTHORIZED');
  }

  // 4. Balance check + deduction (20ms budget, must be atomic)
  const success = await db.transaction(async (tx) => {
    const current = await tx.query(
      'SELECT balance FROM accounts WHERE id = $1 FOR UPDATE',
      [account.id]
    );

    if (current.balance < amount) {
      return false;
    }

    await tx.query(
      'UPDATE accounts SET balance = balance - $1 WHERE id = $2',
      [amount, account.id]
    );

    return true;
  });

  if (!success) {
    return decline('INSUFFICIENT_BALANCE');
  }

  // 5. Log and respond
  await logTransaction({
    card_id: card.id,
    account_id: account.id,
    merchant_id: merchant.mid,
    amount,
    status: 'AUTHORIZED',
    latency_ms: Date.now() - startTime
  });

  return {
    jit_funding: {
      method: 'pgfs.authorization',
      amount: amount
    }
  };
}
```

---

## Phase 4: Settlement & Reconciliation

### Settlement Timeline

```
T+0:      Authorization approved
          └─▶ Balance deducted, transaction logged as AUTHORIZED

T+0 to T+1: Clearing
            └─▶ Merchant submits final transaction details
            └─▶ Amount may differ (tips, partial fulfillment)

T+1 to T+3: Settlement
            └─▶ Money moves from PGFS to card network
            └─▶ Card network pays merchant
            └─▶ Marqeta sends settlement webhook

T+3:      Reconciliation
          └─▶ CompuV reconciles auth vs settlement
          └─▶ Handle discrepancies (partial, reversal)
```

### Settlement Webhook Handler

```javascript
async function handleSettlement(webhook) {
  const { original_auth_id, settled_amount, authorized_amount } = webhook;

  // Find original authorization
  const transaction = await db.query(
    'SELECT * FROM transactions WHERE marqeta_auth_id = $1',
    [original_auth_id]
  );

  if (settled_amount === authorized_amount) {
    // Normal case: settled as authorized
    await db.query(
      'UPDATE transactions SET status = $1, settled_at = $2 WHERE id = $3',
      ['SETTLED', new Date(), transaction.id]
    );
  } else if (settled_amount < authorized_amount) {
    // Partial settlement: refund the difference
    const refundAmount = authorized_amount - settled_amount;

    await db.transaction(async (tx) => {
      // Update transaction
      await tx.query(
        `UPDATE transactions
         SET status = $1, settled_amount = $2, settled_at = $3
         WHERE id = $4`,
        ['PARTIAL_SETTLED', settled_amount, new Date(), transaction.id]
      );

      // Credit back the difference
      await tx.query(
        'UPDATE accounts SET balance = balance + $1 WHERE id = $2',
        [refundAmount, transaction.account_id]
      );

      // Log the adjustment
      await tx.insert('balance_adjustments', {
        account_id: transaction.account_id,
        amount: refundAmount,
        reason: 'PARTIAL_SETTLEMENT',
        transaction_id: transaction.id
      });
    });
  }
}
```

### Daily Reconciliation

```javascript
async function dailyReconciliation() {
  // 1. Get all settlements from card provider (yesterday)
  const settlements = await marqeta.getSettlements({
    date: yesterday()
  });

  // 2. Match with our transaction records
  const mismatches = [];

  for (const settlement of settlements) {
    const ourRecord = await db.query(
      'SELECT * FROM transactions WHERE marqeta_transaction_id = $1',
      [settlement.transaction_id]
    );

    if (!ourRecord) {
      mismatches.push({
        type: 'MISSING_RECORD',
        settlement
      });
      continue;
    }

    if (Math.abs(ourRecord.amount - settlement.amount) > 0.01) {
      mismatches.push({
        type: 'AMOUNT_MISMATCH',
        ourRecord,
        settlement,
        difference: ourRecord.amount - settlement.amount
      });
    }
  }

  // 3. Report and alert
  if (mismatches.length > 0) {
    await alertFinanceTeam('Reconciliation mismatches', {
      date: yesterday(),
      total_settlements: settlements.length,
      mismatches
    });
  }

  // 4. Generate reconciliation report
  await generateReconciliationReport({
    date: yesterday(),
    settlements_count: settlements.length,
    total_settled: sumBy(settlements, 'amount'),
    mismatches_count: mismatches.length
  });
}

// Run daily at 6am
schedule.dailyAt('06:00', dailyReconciliation);
```

---

## Phase 5: Rebate Collection

### Rebate Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                     REBATE COLLECTION                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   Month 1: Startups spend $1M total on OpenAI                   │
│                                                                  │
│   Month 2, Day 1-15: OpenAI calculates rebate                   │
│            └─▶ 20% of $1M = $200K owed to CompuV                │
│                                                                  │
│   Month 2, Day 30: OpenAI remits rebate                         │
│            └─▶ ACH credit to CompuV: $200K                      │
│                                                                  │
│   CompuV booking:                                                │
│            └─▶ Revenue recognized: $200K                         │
│            └─▶ Less: card fees (~$5K)                           │
│            └─▶ Gross margin: $195K                              │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Working Capital Gap

```
Timeline (worst case):

Day 0:    Startup prepays $500K
Day 1-30: Startup spends $500K on compute
Day 30:   Provider month closes
Day 60:   Provider calculates rebate (net 30)
Day 90:   Provider pays rebate (net 60 from close)

Working capital tied up: 90 days
Cash gap: $500K deployed, $100K rebate expected
```

### Mitigation Strategies

| Strategy | Impact | Implementation |
|----------|--------|----------------|
| **Startup prepayment** | Eliminates funding gap | Already in model |
| **Faster rebate cycles** | 30→14 days | Negotiate with providers |
| **Rebate factoring** | 95% immediate | Partner with Pipe, Capchase |
| **Line of credit** | Bridge gap | Secure credit facility |

---

## Account Structure Summary

### CompuV Bank Accounts

```
1. Operating Account (Mercury/Chase)
   └─▶ CompuV operations, payroll, expenses
   └─▶ NOT for customer funds

2. Collection Account (Mercury)
   └─▶ Receives startup prepayments (temporarily)
   └─▶ Swept to funding account within 24-48 hours

3. Card Provider Funding Account (Marqeta PGFS / Stripe Balance)
   └─▶ Pre-funds card transactions
   └─▶ JIT funding source
   └─▶ Maintained at projected spend + buffer

4. Rebate Collection Account (Mercury)
   └─▶ Receives provider rebates
   └─▶ Represents CompuV revenue
```

### Money Flow Summary

```
INFLOWS:
├─▶ Startup prepayments → Collection Account → Funding Account
└─▶ Provider rebates → Rebate Collection Account

OUTFLOWS:
├─▶ Card transactions → Funding Account → Settlement
├─▶ Card provider fees → Funding Account
└─▶ Operating expenses → Operating Account
```

---

## Monitoring & Alerts

### Key Metrics to Track

```javascript
const FUNDING_ALERTS = {
  // PGFS balance low
  low_balance: {
    threshold: () => projectedSpend(7) * 0.5, // 50% of 7-day projection
    severity: 'HIGH',
    action: 'Top up PGFS immediately'
  },

  // High authorization failure rate
  auth_failure_rate: {
    threshold: 0.05, // 5%
    severity: 'MEDIUM',
    action: 'Investigate decline reasons'
  },

  // Settlement mismatch
  settlement_mismatch: {
    threshold: 0.01, // Any mismatch > 1%
    severity: 'HIGH',
    action: 'Manual reconciliation needed'
  },

  // Rebate collection delay
  rebate_delay: {
    threshold: 7, // Days past expected
    severity: 'MEDIUM',
    action: 'Follow up with provider'
  }
};
```

### Dashboard Metrics

| Metric | Update Frequency | Alert Threshold |
|--------|-----------------|-----------------|
| PGFS Balance | Real-time | <$100K |
| Daily Transaction Volume | Hourly | >$500K |
| Authorization Success Rate | Hourly | <95% |
| Settlement Pending | Daily | >3 days old |
| Rebates Outstanding | Weekly | >60 days |

---

## Next Actions

### Week 1
- [ ] Confirm Marqeta PGFS account structure
- [ ] Set up test funding flow in sandbox
- [ ] Design balance tracking database schema

### Week 2-3
- [ ] Implement authorization webhook handler
- [ ] Build settlement reconciliation job
- [ ] Set up monitoring alerts

### Before First Startup
- [ ] Fund PGFS account with initial balance
- [ ] Test end-to-end flow (prepay → authorize → settle)
- [ ] Verify reconciliation process

### Ongoing Operations
- [ ] Daily reconciliation review
- [ ] Weekly PGFS balance review
- [ ] Monthly rebate tracking
