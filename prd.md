# Wallet Demo PRD

## 概述

一个闭环支付系统(Closed Loop Payment System)的Demo，用于模拟和探究资金流转workflow。

## 技术栈

- **前端**: React
- **后端**: FastAPI
- **数据库**: SQLite

---

## 系统角色

### 四角色架构

```
                          ┌─────────────┐
                          │   Lender    │
                          │  (资金方)    │
                          └──────┬──────┘
                                 │ 汇入资金
                                 ▼
┌─────────────┐           ┌─────────────┐           ┌─────────────┐
│   Startup   │◄─────────►│   CompuX    │──────────►│API Provider │
│  (普通用户)  │  管理钱包  │  (管理员)    │  购买服务  │  (服务商)    │
└─────────────┘           └─────────────┘           └─────────────┘
```

### 资金流向

```
Lender ──[$]──► CompuX ──[$]──► API Provider
                  │
                  │ 分配/管理
                  ▼
               Startup (wallet)
```

### 角色职责

| 角色 | 类型 | 职责 | 界面 |
|------|------|------|------|
| **CompuX** | 管理员 | 管理平台、创建Startup钱包、分配资金、支付API Provider | 管理后台 |
| **Startup** | 普通用户 | 使用钱包、消费、查看余额和交易记录 | 用户端 |
| **Lender** | 外部角色 | 向CompuX注资 | 简单操作界面 |
| **API Provider** | 外部角色 | 接收CompuX的支付 | 简单操作界面 |

---

## 核心业务流程

### Lender → CompuX → Startup 资金流

```
┌────────┐      ┌─────────┐      ┌─────────────┐
│ Lender │─────►│ CompuX  │─────►│  Startup    │
└────────┘      │Dashboard│      │  (credit)   │
   发钱($)       └─────────┘      └─────────────┘
                     │
              记录 Funding
              (待分配状态)
                     │
              Allocate 给
              指定 Startup
              (1:1 不可拆分)
                     │
              转换为 Credit
              到 Startup 钱包
```

**规则:**
- 一笔 Funding 只能分配给一个 Startup（1:1 对应，不可拆分）
- 简化设计，不使用复式记账

### CompuX ↔ Startup 钱包管理

**CompuX 对 Startup Wallet 的操作:**
- 创建 (Create)
- 修改 (Update)
- 删除 (Delete)
- 冻结/解冻 (Freeze/Unfreeze)

**CompuX 管理后台界面结构:**
```
┌─────────────────────────────────────────────────────┐
│  CompuX Dashboard                                   │
├─────────────────────────────────────────────────────┤
│                                                     │
│  ┌─────────────────────────────────────────────┐   │
│  │  Startup List                                │   │
│  ├─────────────────────────────────────────────┤   │
│  │  Startup A    [View]                        │   │
│  │  Startup B    [View]                        │   │
│  │  Startup C    [View]                        │   │
│  │  ...                                        │   │
│  └─────────────────────────────────────────────┘   │
│                                                     │
└─────────────────────────────────────────────────────┘
                         │
                         │ 点击 [View]
                         ▼
┌─────────────────────────────────────────────────────┐
│  Startup Detail Page                                │
├─────────────────────────────────────────────────────┤
│  Startup A                                          │
│                                                     │
│  [Wallet 管理]                                      │
│  ├── 余额: $1000                                   │
│  ├── 状态: Active / Frozen                         │
│  ├── [创建] [修改] [删除] [冻结/解冻]               │
│  └── 交易记录...                                   │
│                                                     │
│  (未来可扩展其他模块)                               │
└─────────────────────────────────────────────────────┘
```

---

## 数据模型

> 简化设计，不使用复杂账簿系统

### User

| 字段 | 类型 | 说明 |
|------|------|------|
| id | int | 主键 |
| username | string | 用户名 |
| password_hash | string | 密码哈希 |
| role | enum | admin / startup / lender / api_provider |
| created_at | datetime | 创建时间 |

### Wallet

| 字段 | 类型 | 说明 |
|------|------|------|
| id | int | 主键 |
| user_id | int | 关联用户 (Startup) |
| balance | decimal | Credit 余额 |
| status | enum | active / frozen |
| created_at | datetime | 创建时间 |
| updated_at | datetime | 更新时间 |

### Funding (Lender 汇入记录)

| 字段 | 类型 | 说明 |
|------|------|------|
| id | int | 主键 |
| lender_id | int | 关联 Lender |
| amount | decimal | 金额 |
| status | enum | pending / allocated |
| allocated_to | int | 分配给的 Startup ID (nullable) |
| created_at | datetime | 创建时间 |
| allocated_at | datetime | 分配时间 (nullable) |

### Transaction

| 字段 | 类型 | 说明 |
|------|------|------|
| id | int | 主键 |
| from_wallet_id | int | 来源钱包 (nullable) |
| to_wallet_id | int | 目标钱包 (nullable) |
| amount | decimal | 金额 |
| type | enum | funding_allocated / payment / ... |
| reference_id | int | 关联的 Funding ID 等 (nullable) |
| created_at | datetime | 创建时间 |

---

## 功能需求

### CompuX (管理员)

- [ ] Dashboard 主页 (Startup List)
- [ ] Startup 详情页
  - [ ] 创建 Wallet
  - [ ] 修改 Wallet
  - [ ] 删除 Wallet
  - [ ] 冻结/解冻 Wallet
  - [ ] 查看 Wallet 余额
  - [ ] 查看交易记录
- [ ] 分配 Funding 给 Startup
- [ ] 向 API Provider 支付

### Startup (普通用户)

- [ ] 用户端界面
- [ ] 查看钱包余额
- [ ] 查看交易历史
- [ ] (待补充...)

### Lender (资金方)

- [ ] 简单操作界面
- [ ] 向 CompuX 汇入资金

### API Provider (服务商)

- [ ] 简单操作界面
- [ ] 接收 CompuX 的支付
- [ ] 查看收款记录

---

## 启动说明

### 后端 (FastAPI)

```bash
cd backend
pip install -r requirements.txt
python main.py
```

后端运行在 http://localhost:8000

### 前端 (React)

```bash
cd frontend
npm install
npm run dev
```

前端运行在 http://localhost:5173

### 数据库管理

```bash
cd backend

# 重置数据库并初始化测试数据（推荐）
python seed.py

# 仅重置数据库（清空所有数据）
python seed.py reset

# 仅初始化测试数据（不清空）
python seed.py seed
```

### 测试账户

| 用户名 | 密码 | 角色 | 备注 |
|--------|------|------|------|
| compux | 123 | Admin | 管理员 |
| lender1 | 123 | Lender | 已有 2 笔 pending funding |
| lender2 | 123 | Lender | - |
| startup1 | 123 | Startup | 已有钱包 |
| startup2 | 123 | Startup | 无钱包 |
| openai_api | 123 | API Provider | - |
| anthropic_api | 123 | API Provider | - |
| google_api | 123 | API Provider | - |

### 测试流程

1. 运行 `python seed.py` 初始化测试数据
2. 用 compux 登录 → CompuX Dashboard → 查看 Startup 列表
3. 点击 startup1 → 查看钱包状态
4. 给 startup2 创建钱包
5. 将 pending funding 分配给 startup
6. 用 startup1 登录 → 查看余额变化
7. 用 lender1 登录 → 发送新的 funding

---

## 待讨论

- Startup 用钱包做什么操作？
- CompuX 和 API Provider 之间的交易触发方式？
- 其他业务流程？
