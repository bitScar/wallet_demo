"""初始化测试数据"""
import sys
import os
import hashlib
from database import engine, Base, SessionLocal, User, Wallet, Transaction, StartupApiProvider, Prepayment, CompuXAccount, Authorization
from database import UserRole, WalletStatus

def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()

def reset():
    """重置数据库 - 删除db文件并重建"""
    db_path = "./wallet_demo.db"
    if os.path.exists(db_path):
        os.remove(db_path)
        print(f"已删除 {db_path}")
    Base.metadata.create_all(bind=engine)
    print("数据库已重置")

def seed():
    # 创建表
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()

    try:
        # 清空现有数据
        db.query(Authorization).delete()
        db.query(Prepayment).delete()
        db.query(StartupApiProvider).delete()
        db.query(Transaction).delete()
        db.query(Wallet).delete()
        db.query(CompuXAccount).delete()
        db.query(User).delete()
        db.commit()

        # 创建用户
        users = [
            User(username="compux", password_hash=hash_password("123"), role=UserRole.admin),
            User(username="startup1", password_hash=hash_password("123"), role=UserRole.startup),
            User(username="startup2", password_hash=hash_password("123"), role=UserRole.startup),
            User(username="openai_api", password_hash=hash_password("123"), role=UserRole.api_provider),
            User(username="anthropic_api", password_hash=hash_password("123"), role=UserRole.api_provider),
            User(username="google_api", password_hash=hash_password("123"), role=UserRole.api_provider),
        ]

        for user in users:
            db.add(user)
        db.commit()

        # 获取 startup 用户
        startup1 = db.query(User).filter(User.username == "startup1").first()

        # 给 startup1 创建钱包
        wallet1 = Wallet(user_id=startup1.id, balance=0, status=WalletStatus.active)
        db.add(wallet1)
        db.commit()

        # 初始化 CompuX Account (PGFS)
        compux_account = CompuXAccount(balance=0)
        db.add(compux_account)
        db.commit()

        print("=== 测试数据创建成功 ===")
        print()
        print("账户列表 (密码都是 123):")
        print("  - compux        (Admin)")
        print("  - startup1      (Startup, 已有钱包)")
        print("  - startup2      (Startup, 无钱包)")
        print("  - openai_api    (API Provider)")
        print("  - anthropic_api (API Provider)")
        print("  - google_api    (API Provider)")
        print()
        print("JIT Funding 模式:")
        print("  1. Startup 登录后可以 Prepay 预付款到 CompuX")
        print("  2. API Provider 登录后可以向 Startup 发起 Charge (JIT Authorization)")
        print("  3. CompuX Admin 可以 Settle 待结算的授权")

    finally:
        db.close()

if __name__ == "__main__":
    if len(sys.argv) > 1:
        cmd = sys.argv[1]
        if cmd == "reset":
            reset()
        elif cmd == "seed":
            seed()
        else:
            print("用法: python seed.py [reset|seed]")
            print("  reset - 重置数据库（清空所有数据）")
            print("  seed  - 初始化测试数据")
    else:
        # 默认执行 reset + seed
        reset()
        seed()
