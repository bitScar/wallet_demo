# Development Log

## 2024-XX-XX: Python Enum 跨模块导入问题

### 问题描述

前端注册时报错：`Unexpected token 'I', "Internal S"... is not valid JSON`

实际是后端返回了 500 Internal Server Error，前端尝试解析非 JSON 响应导致。

### 根本原因

在 FastAPI 项目中，`schemas.py` 和 `database.py` 各自定义了相同的 Enum 类型（如 `UserRole`, `WalletStatus` 等），导致：

1. **导入冲突**: `schemas.py` 试图从 `database.py` 导入枚举，但运行时路径问题导致导入失败
2. **类型不匹配**: 即使枚举值相同，不同模块定义的枚举类在 Python 中是不同的类型

```python
# database.py
class UserRole(str, enum.Enum):
    startup = "startup"

# schemas.py
class UserRole(str, Enum):  # 这是另一个类！
    startup = "startup"

# 虽然值相同，但 database.UserRole.startup != schemas.UserRole.startup
```

### 解决方案

在 `main.py` 中区分两套枚举的用途：

```python
# 数据库操作用 DB* 前缀的枚举
from database import UserRole as DBUserRole, WalletStatus as DBWalletStatus, ...

# API schema 验证用 schemas 中的枚举
from schemas import UserRole, WalletStatus, ...
```

使用规则：
- **数据库查询/写入**: 使用 `DBUserRole`, `DBWalletStatus` 等
- **API 参数验证/响应**: 使用 `schemas` 中的枚举

```python
# 数据库查询 - 用 DB 版本
db.query(User).filter(User.role == DBUserRole.startup)

# API 参数 - 用 schemas 版本
def get_users(role: UserRole = None, ...):
```

### 教训总结

1. **枚举定义应统一**: 最好只在一个地方定义枚举，其他地方导入使用
2. **跨模块导入要小心**: 特别是在 FastAPI 这种有多个入口点的项目中
3. **错误信息要追根溯源**: 前端报 JSON 解析错误时，要检查后端是否返回了非 JSON 响应（如 500 错误页面）
4. **SQLAlchemy Enum vs Pydantic Enum**: 数据库模型和 API Schema 用的枚举可能需要分开处理

### 最佳实践建议

```
project/
├── enums.py          # 统一定义所有枚举
├── database.py       # from enums import *
├── schemas.py        # from enums import *
└── main.py           # from enums import *
```

或者接受两套枚举共存，但要清晰命名区分（如本项目的 `DB*` 前缀方案）。
