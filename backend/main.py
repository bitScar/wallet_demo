from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from datetime import datetime
from typing import List
import hashlib

from database import get_db, init_db, User, Wallet, Transaction, StartupApiProvider, Prepayment, CompuXAccount, Authorization
from database import UserRole as DBUserRole, WalletStatus as DBWalletStatus, TransactionType as DBTransactionType, PrepaymentStatus as DBPrepaymentStatus, AuthorizationStatus as DBAuthorizationStatus
from schemas import (
    UserCreate, UserResponse, UserLogin,
    WalletCreate, WalletUpdate, WalletResponse,
    TransactionResponse, StartupWithWallet,
    PrepaymentCreate, PrepaymentResponse,
    AuthorizationCreate, AuthorizationResponse,
    CompuXAccountResponse,
    UserRole, WalletStatus, TransactionType
)

app = FastAPI(title="Wallet Demo API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup():
    init_db()


def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()


# ============== Auth ==============
@app.post("/api/auth/register", response_model=UserResponse)
def register(user: UserCreate, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.username == user.username).first()
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")

    db_user = User(
        username=user.username,
        password_hash=hash_password(user.password),
        role=user.role
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


@app.post("/api/auth/login", response_model=UserResponse)
def login(credentials: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == credentials.username).first()
    if not user or user.password_hash != hash_password(credentials.password):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return user


# ============== Users ==============
@app.get("/api/users", response_model=List[UserResponse])
def get_users(role: UserRole = None, db: Session = Depends(get_db)):
    query = db.query(User)
    if role:
        query = query.filter(User.role == role)
    return query.all()


@app.get("/api/users/{user_id}", response_model=UserResponse)
def get_user(user_id: int, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


# ============== Startups (for CompuX) ==============
@app.get("/api/startups", response_model=List[StartupWithWallet])
def get_startups(db: Session = Depends(get_db)):
    startups = db.query(User).filter(User.role == DBUserRole.startup).all()
    return startups


@app.get("/api/startups/{startup_id}", response_model=StartupWithWallet)
def get_startup(startup_id: int, db: Session = Depends(get_db)):
    startup = db.query(User).filter(
        User.id == startup_id,
        User.role == DBUserRole.startup
    ).first()
    if not startup:
        raise HTTPException(status_code=404, detail="Startup not found")
    return startup


# ============== Wallets ==============
@app.post("/api/wallets", response_model=WalletResponse)
def create_wallet(wallet: WalletCreate, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == wallet.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    existing = db.query(Wallet).filter(Wallet.user_id == wallet.user_id).first()
    if existing:
        raise HTTPException(status_code=400, detail="Wallet already exists for this user")

    db_wallet = Wallet(user_id=wallet.user_id)
    db.add(db_wallet)
    db.commit()
    db.refresh(db_wallet)
    return db_wallet


@app.get("/api/wallets/{wallet_id}", response_model=WalletResponse)
def get_wallet(wallet_id: int, db: Session = Depends(get_db)):
    wallet = db.query(Wallet).filter(Wallet.id == wallet_id).first()
    if not wallet:
        raise HTTPException(status_code=404, detail="Wallet not found")
    return wallet


@app.get("/api/users/{user_id}/wallet", response_model=WalletResponse)
def get_user_wallet(user_id: int, db: Session = Depends(get_db)):
    wallet = db.query(Wallet).filter(Wallet.user_id == user_id).first()
    if not wallet:
        raise HTTPException(status_code=404, detail="Wallet not found")
    return wallet


@app.patch("/api/wallets/{wallet_id}", response_model=WalletResponse)
def update_wallet(wallet_id: int, update: WalletUpdate, db: Session = Depends(get_db)):
    wallet = db.query(Wallet).filter(Wallet.id == wallet_id).first()
    if not wallet:
        raise HTTPException(status_code=404, detail="Wallet not found")

    if update.balance is not None:
        wallet.balance = update.balance
    if update.status is not None:
        wallet.status = update.status

    db.commit()
    db.refresh(wallet)
    return wallet


@app.post("/api/wallets/{wallet_id}/freeze", response_model=WalletResponse)
def freeze_wallet(wallet_id: int, db: Session = Depends(get_db)):
    wallet = db.query(Wallet).filter(Wallet.id == wallet_id).first()
    if not wallet:
        raise HTTPException(status_code=404, detail="Wallet not found")
    wallet.status = DBWalletStatus.frozen
    db.commit()
    db.refresh(wallet)
    return wallet


@app.post("/api/wallets/{wallet_id}/unfreeze", response_model=WalletResponse)
def unfreeze_wallet(wallet_id: int, db: Session = Depends(get_db)):
    wallet = db.query(Wallet).filter(Wallet.id == wallet_id).first()
    if not wallet:
        raise HTTPException(status_code=404, detail="Wallet not found")
    wallet.status = DBWalletStatus.active
    db.commit()
    db.refresh(wallet)
    return wallet


@app.delete("/api/wallets/{wallet_id}")
def delete_wallet(wallet_id: int, db: Session = Depends(get_db)):
    wallet = db.query(Wallet).filter(Wallet.id == wallet_id).first()
    if not wallet:
        raise HTTPException(status_code=404, detail="Wallet not found")

    refunded_amount = 0
    # 如果有余额，创建 refund 交易记录
    if wallet.balance > 0:
        refunded_amount = wallet.balance
        transaction = Transaction(
            from_wallet_id=wallet.id,
            amount=wallet.balance,
            type=DBTransactionType.refund,
        )
        db.add(transaction)

    db.delete(wallet)
    db.commit()
    return {"message": "Wallet deleted", "refunded_amount": refunded_amount}


# ============== Prepayments (Startup 预付款) ==============
@app.post("/api/prepayments", response_model=PrepaymentResponse)
def create_prepayment(prepayment: PrepaymentCreate, db: Session = Depends(get_db)):
    """Startup 预付款给 CompuX (资金进入 PGFS)"""
    if prepayment.amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be positive")

    # 验证 startup
    startup = db.query(User).filter(
        User.id == prepayment.startup_id,
        User.role == DBUserRole.startup
    ).first()
    if not startup:
        raise HTTPException(status_code=404, detail="Startup not found")

    # 获取或创建钱包
    wallet = db.query(Wallet).filter(Wallet.user_id == prepayment.startup_id).first()
    if not wallet:
        raise HTTPException(status_code=400, detail="Startup has no wallet")

    # 获取或创建 CompuX 账户
    compux_account = db.query(CompuXAccount).first()
    if not compux_account:
        compux_account = CompuXAccount(balance=0)
        db.add(compux_account)
        db.flush()

    # 增加 Startup wallet balance (credit)
    wallet.balance += prepayment.amount

    # 增加 CompuX PGFS balance
    compux_account.balance += prepayment.amount

    # 创建预付款记录
    db_prepayment = Prepayment(
        startup_id=prepayment.startup_id,
        amount=prepayment.amount,
        status=DBPrepaymentStatus.completed
    )
    db.add(db_prepayment)

    # 创建交易记录
    transaction = Transaction(
        to_wallet_id=wallet.id,
        amount=prepayment.amount,
        type=DBTransactionType.prepayment,
        reference_id=db_prepayment.id
    )
    db.add(transaction)

    db.commit()
    db.refresh(db_prepayment)

    return PrepaymentResponse(
        id=db_prepayment.id,
        startup_id=db_prepayment.startup_id,
        startup_name=startup.username,
        amount=db_prepayment.amount,
        status=db_prepayment.status.value,
        created_at=db_prepayment.created_at
    )


@app.get("/api/prepayments", response_model=List[PrepaymentResponse])
def get_prepayments(startup_id: int = None, db: Session = Depends(get_db)):
    """获取预付款记录"""
    query = db.query(Prepayment)
    if startup_id:
        query = query.filter(Prepayment.startup_id == startup_id)
    prepayments = query.order_by(Prepayment.created_at.desc()).all()

    result = []
    for p in prepayments:
        startup = db.query(User).filter(User.id == p.startup_id).first()
        result.append(PrepaymentResponse(
            id=p.id,
            startup_id=p.startup_id,
            startup_name=startup.username if startup else None,
            amount=p.amount,
            status=p.status.value,
            created_at=p.created_at
        ))
    return result


# ============== JIT Authorization ==============
@app.post("/api/authorize", response_model=AuthorizationResponse)
def create_authorization(auth: AuthorizationCreate, db: Session = Depends(get_db)):
    """API Provider 发起扣款请求 (JIT Authorization)"""
    if auth.amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be positive")

    # 验证 startup
    startup = db.query(User).filter(
        User.id == auth.startup_id,
        User.role == DBUserRole.startup
    ).first()
    if not startup:
        raise HTTPException(status_code=404, detail="Startup not found")

    # 验证 provider
    provider = db.query(User).filter(
        User.id == auth.provider_id,
        User.role == DBUserRole.api_provider
    ).first()
    if not provider:
        raise HTTPException(status_code=404, detail="API Provider not found")

    # 获取 Startup 钱包 (credit)
    wallet = db.query(Wallet).filter(Wallet.user_id == auth.startup_id).first()
    if not wallet:
        raise HTTPException(status_code=400, detail="Startup has no wallet")
    if wallet.status == DBWalletStatus.frozen:
        raise HTTPException(status_code=400, detail="Wallet is frozen")
    if wallet.balance < auth.amount:
        raise HTTPException(status_code=400, detail="Insufficient credit")

    # 扣减 Startup credit
    wallet.balance -= auth.amount

    # 创建授权记录
    db_auth = Authorization(
        startup_id=auth.startup_id,
        provider_id=auth.provider_id,
        amount=auth.amount,
        status=DBAuthorizationStatus.pending
    )
    db.add(db_auth)

    # 创建交易记录
    transaction = Transaction(
        from_wallet_id=wallet.id,
        amount=auth.amount,
        type=DBTransactionType.authorization,
        reference_id=db_auth.id
    )
    db.add(transaction)

    db.commit()
    db.refresh(db_auth)

    return AuthorizationResponse(
        id=db_auth.id,
        startup_id=db_auth.startup_id,
        startup_name=startup.username,
        provider_id=db_auth.provider_id,
        provider_name=provider.username,
        amount=db_auth.amount,
        status=db_auth.status.value,
        created_at=db_auth.created_at,
        settled_at=db_auth.settled_at
    )


@app.get("/api/authorizations", response_model=List[AuthorizationResponse])
def get_authorizations(startup_id: int = None, provider_id: int = None, status: str = None, db: Session = Depends(get_db)):
    """获取授权记录"""
    query = db.query(Authorization)
    if startup_id:
        query = query.filter(Authorization.startup_id == startup_id)
    if provider_id:
        query = query.filter(Authorization.provider_id == provider_id)
    if status:
        query = query.filter(Authorization.status == status)
    authorizations = query.order_by(Authorization.created_at.desc()).all()

    result = []
    for a in authorizations:
        startup = db.query(User).filter(User.id == a.startup_id).first()
        provider = db.query(User).filter(User.id == a.provider_id).first()
        result.append(AuthorizationResponse(
            id=a.id,
            startup_id=a.startup_id,
            startup_name=startup.username if startup else None,
            provider_id=a.provider_id,
            provider_name=provider.username if provider else None,
            amount=a.amount,
            status=a.status.value,
            created_at=a.created_at,
            settled_at=a.settled_at
        ))
    return result


# ============== Settlement ==============
@app.post("/api/settle/{authorization_id}", response_model=AuthorizationResponse)
def settle_authorization(authorization_id: int, db: Session = Depends(get_db)):
    """结算授权 (从 CompuX PGFS 扣减)"""
    auth = db.query(Authorization).filter(Authorization.id == authorization_id).first()
    if not auth:
        raise HTTPException(status_code=404, detail="Authorization not found")
    if auth.status == DBAuthorizationStatus.settled:
        raise HTTPException(status_code=400, detail="Authorization already settled")

    # 获取 CompuX 账户
    compux_account = db.query(CompuXAccount).first()
    if not compux_account:
        raise HTTPException(status_code=400, detail="CompuX account not found")
    if compux_account.balance < auth.amount:
        raise HTTPException(status_code=400, detail="Insufficient PGFS balance")

    # 扣减 CompuX PGFS balance
    compux_account.balance -= auth.amount

    # 更新授权状态
    auth.status = DBAuthorizationStatus.settled
    auth.settled_at = datetime.utcnow()

    # 创建结算交易记录
    transaction = Transaction(
        amount=auth.amount,
        type=DBTransactionType.settlement,
        reference_id=auth.id
    )
    db.add(transaction)

    db.commit()
    db.refresh(auth)

    startup = db.query(User).filter(User.id == auth.startup_id).first()
    provider = db.query(User).filter(User.id == auth.provider_id).first()

    return AuthorizationResponse(
        id=auth.id,
        startup_id=auth.startup_id,
        startup_name=startup.username if startup else None,
        provider_id=auth.provider_id,
        provider_name=provider.username if provider else None,
        amount=auth.amount,
        status=auth.status.value,
        created_at=auth.created_at,
        settled_at=auth.settled_at
    )


# ============== CompuX Dashboard ==============
@app.get("/api/compux/balance", response_model=CompuXAccountResponse)
def get_compux_balance(db: Session = Depends(get_db)):
    """获取 CompuX PGFS 余额"""
    account = db.query(CompuXAccount).first()
    if not account:
        # 创建默认账户
        account = CompuXAccount(balance=0)
        db.add(account)
        db.commit()
        db.refresh(account)
    return account


@app.get("/api/compux/prepayments", response_model=List[PrepaymentResponse])
def get_compux_prepayments(db: Session = Depends(get_db)):
    """获取所有预付款记录 (CompuX Dashboard)"""
    return get_prepayments(db=db)


@app.get("/api/compux/authorizations", response_model=List[AuthorizationResponse])
def get_compux_authorizations(status: str = None, db: Session = Depends(get_db)):
    """获取所有授权记录 (CompuX Dashboard)"""
    return get_authorizations(status=status, db=db)


# ============== Transactions ==============
@app.get("/api/transactions", response_model=List[TransactionResponse])
def get_transactions(wallet_id: int = None, db: Session = Depends(get_db)):
    query = db.query(Transaction)
    if wallet_id:
        query = query.filter(
            (Transaction.from_wallet_id == wallet_id) |
            (Transaction.to_wallet_id == wallet_id)
        )
    return query.order_by(Transaction.created_at.desc()).all()


# ============== API Providers ==============
@app.get("/api/api-providers", response_model=List[UserResponse])
def get_api_providers(db: Session = Depends(get_db)):
    """获取所有 API Provider"""
    return db.query(User).filter(User.role == DBUserRole.api_provider).all()


@app.get("/api/startups/{startup_id}/api-providers")
def get_startup_api_providers(startup_id: int, db: Session = Depends(get_db)):
    """获取 Startup 可用的 API Provider 列表（含 credit）"""
    associations = db.query(StartupApiProvider).filter(
        StartupApiProvider.startup_id == startup_id
    ).all()

    result = []
    for assoc in associations:
        provider = db.query(User).filter(User.id == assoc.api_provider_id).first()
        if provider:
            result.append({
                "id": provider.id,
                "username": provider.username,
                "role": provider.role.value,
                "created_at": provider.created_at,
                "credit": assoc.credit
            })
    return result


@app.post("/api/startups/{startup_id}/api-providers/{provider_id}")
def add_startup_api_provider(startup_id: int, provider_id: int, db: Session = Depends(get_db)):
    """为 Startup 添加可用的 API Provider"""
    # 验证 startup
    startup = db.query(User).filter(
        User.id == startup_id,
        User.role == DBUserRole.startup
    ).first()
    if not startup:
        raise HTTPException(status_code=404, detail="Startup not found")

    # 验证 provider
    provider = db.query(User).filter(
        User.id == provider_id,
        User.role == DBUserRole.api_provider
    ).first()
    if not provider:
        raise HTTPException(status_code=404, detail="API Provider not found")

    # 检查是否已存在
    existing = db.query(StartupApiProvider).filter(
        StartupApiProvider.startup_id == startup_id,
        StartupApiProvider.api_provider_id == provider_id
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Already added")

    association = StartupApiProvider(startup_id=startup_id, api_provider_id=provider_id)
    db.add(association)
    db.commit()
    return {"message": "API Provider added", "provider_name": provider.username}


@app.delete("/api/startups/{startup_id}/api-providers/{provider_id}")
def remove_startup_api_provider(startup_id: int, provider_id: int, db: Session = Depends(get_db)):
    """移除 Startup 的 API Provider (credit 必须为 0)"""
    association = db.query(StartupApiProvider).filter(
        StartupApiProvider.startup_id == startup_id,
        StartupApiProvider.api_provider_id == provider_id
    ).first()
    if not association:
        raise HTTPException(status_code=404, detail="Association not found")

    # 如果有剩余 credit，不允许移除
    if association.credit > 0:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot remove: ${association.credit:.2f} credit remaining. Refund first."
        )

    db.delete(association)
    db.commit()
    return {"message": "API Provider removed"}


@app.post("/api/startups/{startup_id}/api-providers/{provider_id}/purchase")
def purchase_api_credit(startup_id: int, provider_id: int, amount: float, db: Session = Depends(get_db)):
    """Startup 向 API Provider 购买 credit"""
    if amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be positive")

    # 获取 Startup 钱包
    wallet = db.query(Wallet).filter(Wallet.user_id == startup_id).first()
    if not wallet:
        raise HTTPException(status_code=400, detail="Startup has no wallet")
    if wallet.status == DBWalletStatus.frozen:
        raise HTTPException(status_code=400, detail="Wallet is frozen")
    if wallet.balance < amount:
        raise HTTPException(status_code=400, detail="Insufficient balance")

    # 获取关联记录
    association = db.query(StartupApiProvider).filter(
        StartupApiProvider.startup_id == startup_id,
        StartupApiProvider.api_provider_id == provider_id
    ).first()
    if not association:
        raise HTTPException(status_code=404, detail="API Provider not assigned to this startup")

    # 扣减钱包余额
    wallet.balance -= amount

    # 增加 API Provider credit
    association.credit += amount

    # 创建交易记录
    transaction = Transaction(
        from_wallet_id=wallet.id,
        amount=amount,
        type=DBTransactionType.payment,
        reference_id=provider_id,  # 记录是向哪个 Provider 购买
    )
    db.add(transaction)
    db.commit()

    return {
        "message": "Purchase successful",
        "amount": amount,
        "new_balance": wallet.balance,
        "new_credit": association.credit
    }


@app.post("/api/startups/{startup_id}/api-providers/{provider_id}/refund")
def refund_api_credit(
    startup_id: int,
    provider_id: int,
    amount: float,
    db: Session = Depends(get_db)
):
    """退还 API Provider credit 给 Startup 钱包 (Admin 操作)"""
    if amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be positive")

    # 获取关联记录
    association = db.query(StartupApiProvider).filter(
        StartupApiProvider.startup_id == startup_id,
        StartupApiProvider.api_provider_id == provider_id
    ).first()
    if not association:
        raise HTTPException(status_code=404, detail="Association not found")
    if association.credit < amount:
        raise HTTPException(status_code=400, detail="Insufficient credit to refund")

    # 获取 Startup 钱包
    wallet = db.query(Wallet).filter(Wallet.user_id == startup_id).first()
    if not wallet:
        raise HTTPException(status_code=400, detail="Startup has no wallet")

    # 退还 credit
    association.credit -= amount
    wallet.balance += amount

    # 创建退款交易记录
    transaction = Transaction(
        to_wallet_id=wallet.id,
        amount=amount,
        type=DBTransactionType.refund,
        reference_id=provider_id,
    )
    db.add(transaction)
    db.commit()

    return {
        "message": "Refund successful",
        "amount": amount,
        "new_balance": wallet.balance,
        "new_credit": association.credit
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
