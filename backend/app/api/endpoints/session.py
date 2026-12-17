from fastapi import APIRouter, Request, Response, HTTPException
from app.core.config import settings
from app.core.response import success
from app.schemas.user import LoginRequest
from app.services.auth import authenticate_user

router = APIRouter()


@router.post("/session")
async def sign_in(payload: LoginRequest, request: Request, response: Response):
    if request.headers.get("x-testpilot") != "1":
        raise HTTPException(403, "请求来源未验证")
    data = await authenticate_user(payload)
    response.set_cookie("tp_session", data.pop("token"), httponly=True, samesite="strict",
                        secure=request.url.scheme == "https" or settings.COOKIE_SECURE,
                        max_age=settings.JWT_EXPIRE_DAYS * 86400)
    return success({**data, "admin": data["user"] == "admin"})


@router.delete("/session")
async def sign_out(request: Request, response: Response):
    if request.headers.get("x-testpilot") != "1":
        raise HTTPException(403, "请求来源未验证")
    response.delete_cookie("tp_session")
    return success(None)
