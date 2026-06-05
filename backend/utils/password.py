from __future__ import annotations

import bcrypt
from werkzeug.security import check_password_hash


def _looks_like_bcrypt(password_hash: str) -> bool:
    return isinstance(password_hash, str) and password_hash.startswith(("$2a$", "$2b$", "$2y$"))


def verify_password(password_hash: str, password: str) -> bool:
    if not password_hash or not password:
        return False
    if _looks_like_bcrypt(password_hash):
        try:
            return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
        except Exception:
            return False
    try:
        return check_password_hash(password_hash, password)
    except Exception:
        return False
