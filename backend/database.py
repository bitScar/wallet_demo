from sqlalchemy import create_engine, Column, Integer, String, Float, Enum, DateTime, ForeignKey
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, relationship
from datetime import datetime
import enum

SQLALCHEMY_DATABASE_URL = "sqlite:///./wallet_demo.db"

engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class UserRole(str, enum.Enum):
    admin = "admin"
    startup = "startup"
    api_provider = "api_provider"


class WalletStatus(str, enum.Enum):
    active = "active"
    frozen = "frozen"


class PrepaymentStatus(str, enum.Enum):
    pending = "pending"
    completed = "completed"


class AuthorizationStatus(str, enum.Enum):
    pending = "pending"
    settled = "settled"


class TransactionType(str, enum.Enum):
    prepayment = "prepayment"          # Startup 预付给 CompuX
    authorization = "authorization"    # JIT 授权 (扣减 credit)
    settlement = "settlement"          # 结算 (扣减 CompuX PGFS)
    payment = "payment"                # 直接支付
    refund = "refund"                  # 删除钱包时余额返还


# Models
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    password_hash = Column(String)
    role = Column(Enum(UserRole))
    created_at = Column(DateTime, default=datetime.utcnow)

    wallet = relationship("Wallet", back_populates="user", uselist=False)


class Wallet(Base):
    __tablename__ = "wallets"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    balance = Column(Float, default=0.0)
    status = Column(Enum(WalletStatus), default=WalletStatus.active)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="wallet")


class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(Integer, primary_key=True, index=True)
    from_wallet_id = Column(Integer, ForeignKey("wallets.id"), nullable=True)
    to_wallet_id = Column(Integer, ForeignKey("wallets.id"), nullable=True)
    amount = Column(Float)
    type = Column(Enum(TransactionType))
    reference_id = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Prepayment(Base):
    """Startup 预付给 CompuX 的资金记录"""
    __tablename__ = "prepayments"

    id = Column(Integer, primary_key=True, index=True)
    startup_id = Column(Integer, ForeignKey("users.id"))
    amount = Column(Float)
    status = Column(Enum(PrepaymentStatus), default=PrepaymentStatus.completed)
    created_at = Column(DateTime, default=datetime.utcnow)


class CompuXAccount(Base):
    """CompuX 的 PGFS 账户 (模拟支付网关资金池)"""
    __tablename__ = "compux_account"

    id = Column(Integer, primary_key=True, index=True)
    balance = Column(Float, default=0.0)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Authorization(Base):
    """JIT 授权记录 (API Provider 发起的扣款请求)"""
    __tablename__ = "authorizations"

    id = Column(Integer, primary_key=True, index=True)
    startup_id = Column(Integer, ForeignKey("users.id"))
    provider_id = Column(Integer, ForeignKey("users.id"))
    amount = Column(Float)
    status = Column(Enum(AuthorizationStatus), default=AuthorizationStatus.pending)
    created_at = Column(DateTime, default=datetime.utcnow)
    settled_at = Column(DateTime, nullable=True)


class StartupApiProvider(Base):
    """Startup 可用的 API Provider 关联表"""
    __tablename__ = "startup_api_providers"

    id = Column(Integer, primary_key=True, index=True)
    startup_id = Column(Integer, ForeignKey("users.id"))
    api_provider_id = Column(Integer, ForeignKey("users.id"))
    credit = Column(Float, default=0.0)  # Startup 分配给该 Provider 的 credit
    created_at = Column(DateTime, default=datetime.utcnow)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    Base.metadata.create_all(bind=engine)
