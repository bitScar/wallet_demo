# JIT Funding Migration Tasks

基于 `money_flow_jit_funding.md` 的简化 Demo 实现任务列表。

---

## Phase 1: 数据模型调整

### 1.1 移除 Lender 角色
- [x] **DONE** - 删除 `UserRole.lender`
- [x] **DONE** - 删除 `Funding` 表 (Lender → CompuX 的资金流)
- [x] **DONE** - 更新 seed.py 移除 lender 用户

### 1.2 新增 Prepayment 模型
- [x] **DONE** - 创建 `Prepayment` 表 (Startup 预付给 CompuX)
  - `id`, `startup_id`, `amount`, `status` (pending/completed), `created_at`

### 1.3 新增 CompuX 账户余额
- [x] **DONE** - 创建 `CompuXAccount` 表 (模拟 PGFS)
  - `id`, `balance`, `updated_at`

### 1.4 调整 Transaction 类型
- [x] **DONE** - 新增 TransactionType: `prepayment`, `authorization`, `settlement`
- [x] **DONE** - 移除或保留旧类型 `funding_allocated` (已移除)

---

## Phase 2: 后端 API 调整

### 2.1 移除 Lender 相关 API
- [x] **DONE** - 删除 `POST /api/fundings` (Lender 创建 funding)
- [x] **DONE** - 删除 `GET /api/fundings`
- [x] **DONE** - 删除 `POST /api/fundings/{id}/allocate`

### 2.2 新增 Startup Prepayment API
- [x] **DONE** - `POST /api/prepayments` - Startup 预付款
  - 参数: `startup_id`, `amount`
  - 效果: 增加 Startup wallet balance, 增加 CompuX PGFS balance

### 2.3 新增 JIT Authorization 模拟 API
- [x] **DONE** - `POST /api/authorize` - 模拟 Provider 发起扣款请求
  - 参数: `startup_id`, `provider_id`, `amount`
  - 效果: 检查 credit, 扣减 credit, 记录 authorization (pending)

### 2.4 新增 Settlement API
- [x] **DONE** - `POST /api/settle/{authorization_id}` - 模拟结算
  - 效果: 将 authorization 状态改为 settled, 扣减 CompuX PGFS balance

### 2.5 CompuX Dashboard API
- [x] **DONE** - `GET /api/compux/balance` - 获取 CompuX PGFS 余额
- [x] **DONE** - `GET /api/compux/prepayments` - 获取所有预付款记录
- [x] **DONE** - `GET /api/compux/authorizations` - 获取所有授权记录

---

## Phase 3: 前端调整

### 3.1 移除 Lender 相关
- [x] **DONE** - 删除 Lender Dashboard 页面
- [x] **DONE** - 删除 CompuX Dashboard 的 Pending Fundings 区域
- [x] **DONE** - 删除 types.ts 中的 Funding 相关类型

### 3.2 Startup Dashboard 调整
- [x] **DONE** - 新增 "Prepay" 按钮/表单 (向 CompuX 预付)
- [x] **DONE** - 保留 API Provider 列表和 Purchase 功能

### 3.3 CompuX Dashboard 调整
- [x] **DONE** - 显示 PGFS Balance (总余额)
- [x] **DONE** - 显示 Prepayments 列表
- [x] **DONE** - 显示 Pending Authorizations (待结算)

### 3.4 API Provider Dashboard (新增)
- [x] **DONE** - 显示收到的 credits (来自各 Startup)
- [x] **DONE** - "Charge" 按钮模拟发起扣款 (触发 JIT authorization)
- [x] **DONE** - 显示 Authorization 历史

---

## Phase 4: Seed 数据调整

- [x] **DONE** - 移除 lender1, lender2 用户
- [x] **DONE** - 初始化 CompuX Account (PGFS balance = 0)
- [x] **DONE** - 可选: 预设一些测试数据

---

## 新资金流向

```
Startup --[prepay $500]--> CompuX PGFS
                              |
Startup wallet += $500        |
                              v
API Provider --[charge $100]--+
       |                      |
       | JIT Authorization    |
       v                      |
Startup credit -= $100        |
                              |
Settlement (T+1~3)            |
       |                      |
       v                      v
CompuX PGFS -= $100    Provider receives $100
```

---

## 进度追踪

| Phase | 总任务数 | 已完成 | 进度 |
|-------|---------|-------|------|
| Phase 1 | 6 | 6 | 100% |
| Phase 2 | 8 | 8 | 100% |
| Phase 3 | 8 | 8 | 100% |
| Phase 4 | 3 | 3 | 100% |
| **Total** | **25** | **25** | **100%** |
