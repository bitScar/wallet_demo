# Wallet Demo 业务逻辑文档

## 系统概述

这是一个闭环支付系统 (Closed Loop Payment System) Demo，模拟资金从资金方流转到创业公司钱包的完整流程。系统采用简化的单式记账模式，不使用复式记账。

---

## 四角色架构

```
                          ┌─────────────┐
                          │   Lender    │
                          │  (资金方)    │
                          └──────┬──────┘
                                 │ 发送 Funding
                                 ▼
┌─────────────┐           ┌─────────────┐           ┌─────────────┐
│   Startup   │◄─────────►│   CompuX    │──────────►│API Provider │
│  (创业公司)  │  管理钱包  │  (管理员)    │  分配使用  │  (服务商)    │
└─────────────┘           └─────────────┘           └─────────────┘
```

### 角色职责

| 角色 | 类型 | 职责 | 界面功能 |
|------|------|------|----------|
| **CompuX** | admin | 平台管理员 | 查看所有 Startup、管理钱包、分配 Funding、管理 Startup 可用的 API Provider |
| **Startup** | startup | 普通用户 | 查看钱包余额、查看交易记录 |
| **Lender** | lender | 资金方 | 向 CompuX 发送资金、查看自己的 Funding 历史 |
| **API Provider** | api_provider | 服务商 | 被分配给 Startup 使用 |

---

## 数据模型

### User (用户)
```
id              主键
username        用户名 (唯一)
password_hash   密码哈希 (SHA256)
role            角色: admin / startup / lender / api_provider
created_at      创建时间
```

### Wallet (钱包)
```
id              主键
user_id         关联用户 (1:1 关系，仅 Startup 有钱包)
balance         余额 (float)
status          状态: active / frozen
created_at      创建时间
updated_at      更新时间
```

**业务规则：**
- 每个 Startup 最多只能有一个钱包
- 钱包删除时，如有余额会创建 refund 类型的 Transaction 记录

### Funding (资金注入记录)
```
id              主键
lender_id       关联 Lender
amount          金额
status          状态: pending / allocated
allocated_to    分配给的 Startup ID (nullable)
created_at      创建时间
allocated_at    分配时间 (nullable)
```

**业务规则：**
- Funding 是 1:1 关系，一笔 Funding 只能分配给一个 Startup
- Funding 不可拆分
- 已分配的 Funding 不可重复分配

### Transaction (交易记录)
```
id              主键
from_wallet_id  来源钱包 (nullable)
to_wallet_id    目标钱包 (nullable)
amount          金额
type            类型: funding_allocated / payment / refund
reference_id    关联的 Funding ID (nullable)
created_at      创建时间
```

**交易类型说明：**
- `funding_allocated`: Funding 分配给 Startup 钱包时创建
- `payment`: 支付交易 (预留，目前未实现)
- `refund`: 钱包删除时余额返还的记录

### StartupApiProvider (Startup-API Provider 关联表)
```
id              主键
startup_id      关联 Startup
api_provider_id 关联 API Provider
created_at      创建时间
```

**业务规则：**
- 多对多关系：一个 Startup 可以使用多个 API Provider，一个 API Provider 可以服务多个 Startup
- 由 CompuX 管理员分配

---

## 核心业务流程

### 1. Lender 资金注入流程

```
┌──────────┐    createFunding     ┌───────────────────┐
│  Lender  │ ─────────────────►   │  Funding (pending)│
│ Dashboard│      发送金额        └───────────────────┘
└──────────┘
```

**流程说明：**
1. Lender 登录后在 Dashboard 输入金额
2. 调用 `POST /api/fundings?lender_id={id}` 创建 Funding
3. Funding 状态为 `pending`，等待 CompuX 分配

**前端位置：** `LenderDashboard.tsx`

---

### 2. CompuX 分配 Funding 流程

```
┌─────────────────────┐
│ Funding (pending)   │
└──────────┬──────────┘
           │ allocateFunding(fundingId, startupId)
           ▼
┌─────────────────────┐    ┌─────────────────────┐
│ Funding (allocated) │    │ Transaction         │
│ allocated_to = xxx  │    │ type = funding_     │
│ allocated_at = now  │    │        allocated    │
└─────────────────────┘    │ to_wallet_id = xxx  │
                           └─────────────────────┘
           │
           │ wallet.balance += amount
           ▼
┌─────────────────────┐
│ Startup Wallet      │
│ balance 增加        │
└─────────────────────┘
```

**流程说明：**
1. CompuX 在 Dashboard 查看 Pending Fundings 列表
2. 从下拉框选择目标 Startup (必须已有钱包)
3. 调用 `POST /api/fundings/{id}/allocate`
4. 系统执行：
   - 更新 Funding 状态为 `allocated`
   - 设置 `allocated_to` 和 `allocated_at`
   - 增加 Startup 钱包余额
   - 创建 `funding_allocated` 类型的 Transaction

**业务约束：**
- 目标 Startup 必须已有钱包
- 已分配的 Funding 不可再次分配

**前端位置：** `CompuXDashboard.tsx`

---

### 3. 钱包管理流程

#### 3.1 创建钱包
```
CompuX ── createWallet(userId) ──► Wallet (active, balance=0)
```
- 每个 Startup 最多一个钱包
- 初始余额为 0，状态为 active

#### 3.2 冻结/解冻钱包
```
CompuX ── freezeWallet(walletId) ──► Wallet.status = frozen
CompuX ── unfreezeWallet(walletId) ──► Wallet.status = active
```
- 冻结后 Startup 看到提示信息

#### 3.3 删除钱包
```
┌─────────────────┐
│ Wallet          │
│ balance > 0 ?   │
└────────┬────────┘
         │
    ┌────┴────┐
    │  Yes    │
    ▼         │
┌─────────────┐     │
│ Transaction │     │
│ type=refund │     │
│ from_wallet │     │
└─────────────┘     │
         │          │
         ▼          ▼
    ┌─────────────────┐
    │ DELETE Wallet   │
    └─────────────────┘
```
- 删除钱包时如有余额，会创建 refund 类型的 Transaction 记录
- 返回 `{"message": "Wallet deleted", "refunded_amount": xxx}`

**前端位置：** `StartupDetail.tsx`

---

### 4. API Provider 分配流程

```
┌────────────────┐
│ All Providers  │
│ (系统中所有的) │
└───────┬────────┘
        │ addStartupApiProvider(startupId, providerId)
        ▼
┌─────────────────────────┐
│ StartupApiProvider      │
│ startup_id              │
│ api_provider_id         │
└─────────────────────────┘
        │
        │ removeStartupApiProvider
        ▼
┌────────────────┐
│ 移除关联       │
└────────────────┘
```

**流程说明：**
1. CompuX 进入 Startup Detail 页面
2. 查看已分配的 API Provider 列表
3. 从可用 Provider 下拉框添加新 Provider
4. 或点击 Remove 移除已分配的 Provider

**前端位置：** `StartupDetail.tsx`

---

## API 端点汇总

### 认证
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/auth/register | 注册用户 |
| POST | /api/auth/login | 用户登录 |

### 用户
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/users | 获取用户列表 (可按 role 过滤) |
| GET | /api/users/{id} | 获取单个用户 |

### Startup (CompuX 专用)
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/startups | 获取所有 Startup (含钱包信息) |
| GET | /api/startups/{id} | 获取单个 Startup |

### 钱包
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/wallets | 创建钱包 |
| GET | /api/wallets/{id} | 获取钱包 |
| GET | /api/users/{id}/wallet | 获取用户的钱包 |
| PATCH | /api/wallets/{id} | 更新钱包 (balance/status) |
| POST | /api/wallets/{id}/freeze | 冻结钱包 |
| POST | /api/wallets/{id}/unfreeze | 解冻钱包 |
| DELETE | /api/wallets/{id} | 删除钱包 |

### Funding
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/fundings?lender_id={id} | 创建 Funding |
| GET | /api/fundings | 获取所有 Funding (可按 status 过滤) |
| POST | /api/fundings/{id}/allocate | 分配 Funding 给 Startup |

### 交易
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/transactions | 获取交易记录 (可按 wallet_id 过滤) |

### API Provider
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/api-providers | 获取所有 API Provider |
| GET | /api/startups/{id}/api-providers | 获取 Startup 已分配的 Provider |
| POST | /api/startups/{id}/api-providers/{pid} | 为 Startup 添加 Provider |
| DELETE | /api/startups/{id}/api-providers/{pid} | 移除 Startup 的 Provider |

---

## 状态流转图

### Funding 状态
```
pending ────────► allocated
         allocate
```

### Wallet 状态
```
        freeze          unfreeze
active ◄──────► frozen ◄────────►
```

---

## 资金流向总览

```
         $                    $
Lender ────► [Funding] ────► Startup Wallet
               │
               │ CompuX allocate
               │
               ▼
         Transaction
      (funding_allocated)
```

**完整流程：**
1. Lender 发送资金 → 创建 Pending Funding
2. CompuX 分配 Funding → 选择有钱包的 Startup
3. 系统自动：Funding 状态变更 + 钱包余额增加 + 创建 Transaction
4. Startup 查看余额变化和交易历史

---

## 权限控制

| 功能 | admin | startup | lender | api_provider |
|------|-------|---------|--------|--------------|
| 查看所有 Startup | ✓ | | | |
| 管理钱包 (CRUD) | ✓ | | | |
| 分配 Funding | ✓ | | | |
| 管理 API Provider 分配 | ✓ | | | |
| 查看自己的钱包 | | ✓ | | |
| 发送 Funding | | | ✓ | |
| 查看自己的 Funding 历史 | | | ✓ | |

---

## 待实现功能

- [ ] Startup 向 API Provider 支付 (payment 类型 Transaction)
- [ ] API Provider 界面 (接收支付、查看收款记录)
- [ ] CompuX 向 API Provider 支付
