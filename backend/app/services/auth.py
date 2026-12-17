from datetime import datetime, timedelta, timezone

import jwt
from hashlib import sha256
from fastapi import HTTPException
from loguru import logger

from app.core.config import settings
from app.modules.persistence import user_store
from app.security.password_hasher import hash_password, verify_password
from app.schemas.user import LoginRequest


def _create_access_token(username: str, password_hash: str) -> str:
    expire_at = datetime.now(timezone.utc) + timedelta(days=settings.JWT_EXPIRE_DAYS)
    payload = {
        "sub": username,
        "credential": sha256(password_hash.encode()).hexdigest(),
        "username": username,
        "exp": expire_at,
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


async def authenticate_user(request: LoginRequest) -> dict:
    logger.info(f"Attempting login for user: {request.username}")

    user = await user_store.get_user_by_username(request.username)
    if not user:
        logger.warning(f"Failed login attempt for user: {request.username} (not found)")
        raise HTTPException(status_code=401, detail="账号或密码不正确")

    if not user.get("is_active", 0):
        raise HTTPException(status_code=403, detail="账号已禁用")

    is_valid, needs_upgrade = verify_password(request.password, user.get("password") or "")
    if not is_valid:
        logger.warning(f"Failed login attempt for user: {request.username} (wrong password)")
        raise HTTPException(status_code=401, detail="账号或密码不正确")

    if needs_upgrade:
        try:
            upgraded = hash_password(request.password)
            await user_store.update_user_password_hash(request.username, upgraded)
            user["password"] = upgraded
        except Exception as exc:
            logger.warning(f"Password hash upgrade failed for user {request.username}: {exc}")

    token = _create_access_token(request.username, user["password"])
    logger.success(f"User {request.username} authenticated successfully.")
    return {
        "token": token,
        "user": request.username,
        "user_id": user["id"],
    }
