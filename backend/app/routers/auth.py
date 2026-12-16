
import os
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from dotenv import load_dotenv
from jose import JWTError, jwt
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.exc import IntegrityError
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

pwd_context = CryptContext(
    schemes=["pbkdf2_sha256"],
    deprecated="auto"
)

load_dotenv()
SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    return pwd_context.verify(password, hashed_password)


def create_access_token(user_id: int) -> str:
    if not SECRET_KEY:
        raise HTTPException(
            status_code=500,
            detail="SECRET_KEY is not configured"
        )

    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": str(user_id),
        "exp": expire
    }

    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


@router.post("/register", response_model=schemas.TokenResponse)
def register(
    user_data: schemas.UserRegister,
    db: Session = Depends(get_db)
):
    if not SECRET_KEY:
        raise HTTPException(status_code=503, detail="SECRET_KEY is not configured; set it in backend/.env and restart the server")
    email = user_data.email.strip().lower()

    existing_user = db.query(models.User).filter(
        models.User.email == email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Email already registered"
        )

    user = models.User(
        name=user_data.name.strip(),
        email=email,
        hashed_password=hash_password(user_data.password)
    )

    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if db.query(models.User).filter(models.User.email == email).first():
            raise HTTPException(status_code=400, detail="Email already registered")
        raise HTTPException(status_code=500, detail="Account could not be saved due to a database constraint")
    db.refresh(user)

    token = create_access_token(user.id)

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user
    }


@router.post("/login", response_model=schemas.TokenResponse)
def login(
    user_data: schemas.UserLogin,
    db: Session = Depends(get_db)
):
    if not SECRET_KEY:
        raise HTTPException(status_code=503, detail="SECRET_KEY is not configured; set it in backend/.env and restart the server")
    email = user_data.email.strip().lower()

    user = db.query(models.User).filter(
        models.User.email == email
    ).first()

    if not user or not verify_password(
        user_data.password,
        user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    token = create_access_token(user.id)

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user
    }


bearer = HTTPBearer(auto_error=False)

def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer),
    db: Session = Depends(get_db),
):
    """Resolve a bearer token when present; reject malformed or expired tokens."""
    if credentials is None:
        return None
    unauthorized = HTTPException(status_code=401, detail="Invalid or expired session", headers={"WWW-Authenticate": "Bearer"})
    if not SECRET_KEY:
        raise unauthorized
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM], options={"require_exp": True, "require_sub": True})
        if payload.get("purpose") is not None:
            raise unauthorized
        user_id = int(payload["sub"])
    except (JWTError, ValueError, TypeError, KeyError):
        raise unauthorized
    user = db.get(models.User, user_id)
    if user is None:
        raise unauthorized
    return user


def require_current_user(user=Depends(get_optional_current_user)):
    """Require a valid authenticated user for private API routes."""
    if user is None:
        raise HTTPException(status_code=401, detail="Authentication required", headers={"WWW-Authenticate": "Bearer"})
    return user


@router.get("/me", response_model=schemas.UserResponse)
def current_user(user=Depends(require_current_user)):
    return user

    
# Password recovery uses SMTP delivery and single-use, password-bound signed tokens.
import hashlib
import hmac
import smtplib
import ssl
from email.message import EmailMessage
from pydantic import BaseModel, Field

class ResetRequest(BaseModel):
    email: str = Field(min_length=5, max_length=150)

class ResetConfirm(BaseModel):
    token: str = Field(max_length=4096)
    password: str = Field(min_length=8, max_length=128)

def password_binding(user):
    return hmac.new(SECRET_KEY.encode(), user.hashed_password.encode(), hashlib.sha256).hexdigest()

@router.post("/forgot-password")
def forgot_password(data: ResetRequest, db: Session = Depends(get_db)):
    host, sender = os.getenv("SMTP_HOST"), os.getenv("SMTP_FROM")
    if not SECRET_KEY or not host or not sender:
        raise HTTPException(status_code=503, detail="Password recovery email is not configured")
    user = db.query(models.User).filter_by(email=data.email.strip().lower()).first()
    if user:
        token = jwt.encode({"sub": str(user.id), "purpose": "password-reset", "binding": password_binding(user), "exp": datetime.now(timezone.utc) + timedelta(minutes=15)}, SECRET_KEY, algorithm=ALGORITHM)
        origin = os.getenv("FRONTEND_URL", "http://127.0.0.1:5173").rstrip("/")
        msg = EmailMessage()
        msg["Subject"] = "AgroNexa password reset"
        msg["From"] = sender
        msg["To"] = user.email
        msg.set_content(f"Reset your password within 15 minutes: {origin}/reset-password?token={token}\nIgnore this email if you did not request it.")
        try:
            with smtplib.SMTP(host, int(os.getenv("SMTP_PORT", "587")), timeout=10) as smtp:
                smtp.starttls(context=ssl.create_default_context())
                if os.getenv("SMTP_USER"):
                    smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
                smtp.send_message(msg)
        except (OSError, smtplib.SMTPException, ValueError, KeyError):
            # Keep the response identical for existing and unknown accounts.
            import logging
            logging.getLogger(__name__).warning("Password reset email delivery failed")
    return {"message": "If the account exists, a reset link will be sent."}

@router.post("/reset-password")
def reset_password(data: ResetConfirm, db: Session = Depends(get_db)):
    invalid = HTTPException(status_code=400, detail="Invalid or expired reset link")
    if not SECRET_KEY:
        raise invalid
    try:
        claims = jwt.decode(data.token, SECRET_KEY, algorithms=[ALGORITHM], options={"require_exp": True, "require_sub": True})
        if claims.get("purpose") != "password-reset":
            raise invalid
        user = db.get(models.User, int(claims["sub"]))
        if not user or not hmac.compare_digest(str(claims.get("binding", "")), password_binding(user)):
            raise invalid
    except (JWTError, ValueError, TypeError, KeyError):
        raise invalid
    old_hash = user.hashed_password
    changed = db.query(models.User).filter_by(id=user.id, hashed_password=old_hash).update({"hashed_password": hash_password(data.password)})
    if changed != 1:
        db.rollback()
        raise invalid
    db.commit()
    return {"message": "Password updated. Please log in."}
