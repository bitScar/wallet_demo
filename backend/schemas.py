from pydantic import BaseModel
from datetime import datetime
from typing import Optional
from enum import Enum


class UserRole(str, Enum):
    admin = "admin"
    startup = "startup"
    api_provider = "api_provider"


class WalletStatus(str, Enum):
    active = "active"
    frozen = "frozen"


class PrepaymentStatus(str, Enum):
    pending = "pending"
    completed = "completed"


class AuthorizationStatus(str, Enum):
    pending = "pending"
    settled = "settled"


class TransactionType(str, Enum):
    prepayment = "prepayment"
    authorization = "authorization"
    settlement = "settlement"
    payment = "payment"
    refund = "refund"


# User schemas
class UserCreate(BaseModel):
    username: str
    password: str
    role: UserRole


class UserResponse(BaseModel):
    id: int
    username: str
    role: UserRole
    created_at: datetime

    class Config:
        from_attributes = True


class UserLogin(BaseModel):
    username: str
    password: str


# Wallet schemas
class WalletCreate(BaseModel):
    user_id: int


class WalletUpdate(BaseModel):
    balance: Optional[float] = None
    status: Optional[WalletStatus] = None


class WalletResponse(BaseModel):
    id: int
    user_id: int
    balance: float
    status: WalletStatus
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Transaction schemas
class TransactionResponse(BaseModel):
    id: int
    from_wallet_id: Optional[int]
    to_wallet_id: Optional[int]
    amount: float
    type: TransactionType
    reference_id: Optional[int]
    created_at: datetime

    class Config:
        from_attributes = True


# Startup with wallet info
class StartupWithWallet(BaseModel):
    id: int
    username: str
    wallet: Optional[WalletResponse]

    class Config:
        from_attributes = True


# Prepayment schemas
class PrepaymentCreate(BaseModel):
    startup_id: int
    amount: float


class PrepaymentResponse(BaseModel):
    id: int
    startup_id: int
    startup_name: Optional[str] = None
    amount: float
    status: PrepaymentStatus
    created_at: datetime

    class Config:
        from_attributes = True


# Authorization schemas
class AuthorizationCreate(BaseModel):
    startup_id: int
    provider_id: int
    amount: float


class AuthorizationResponse(BaseModel):
    id: int
    startup_id: int
    startup_name: Optional[str] = None
    provider_id: int
    provider_name: Optional[str] = None
    amount: float
    status: AuthorizationStatus
    created_at: datetime
    settled_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# CompuX Account schemas
class CompuXAccountResponse(BaseModel):
    id: int
    balance: float
    updated_at: datetime

    class Config:
        from_attributes = True
