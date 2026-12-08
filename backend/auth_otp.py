"""
Zero-Cost Authentication, Password Hashing, JWT, and Free Email OTP Service
for the School Diamond Jubilee Fund Management Backend (FastAPI).

Supports two ₹0-cost verification modes (zero paid SMS/WhatsApp spend):
  1. ADMIN_APPROVAL: Register with Mobile + Password; account stays blocked until
     an Admin verifies the volunteer via a quick call/WhatsApp and clicks Approve.
  2. EMAIL_OTP: Free Email OTP via Supabase Auth built-in emailer (or local ConsoleDev).
"""

from __future__ import annotations

import abc
import hashlib
import hmac
import logging
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client, create_client

logger = logging.getLogger("diamond_jubilee.auth")

VerificationMode = Literal["ADMIN_APPROVAL", "EMAIL_OTP"]
OTPPurpose = Literal["REGISTER", "RESET_PASSWORD"]

INDIAN_MOBILE_REGEX = re.compile(r"^\+91[6-9]\d{9}$")
EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
OTP_TTL_MINUTES = 10
OTP_MAX_ATTEMPTS = 5
JWT_ALGORITHM = "HS256"
JWT_EXPIRY_HOURS = 12

bearer_scheme = HTTPBearer(auto_error=False)


def get_supabase_admin() -> Client:
    url = os.getenv("SUPABASE_URL", "").strip()
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not url or not service_key:
        raise RuntimeError(
            "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured in backend environment."
        )
    return create_client(url, service_key)


def _get_jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET", "").strip()
    if len(secret) < 32:
        raise RuntimeError("JWT_SECRET must be set and at least 32 characters long.")
    return secret


def _get_otp_hmac_secret() -> bytes:
    secret = os.getenv("OTP_HMAC_SECRET", "").strip() or os.getenv("JWT_SECRET", "").strip()
    if len(secret) < 32:
        raise RuntimeError("OTP_HMAC_SECRET (or JWT_SECRET) must be at least 32 characters long.")
    return secret.encode("utf-8")


def normalize_indian_mobile(raw_mobile: str) -> str:
    """Normalize input phone string into E.164 Indian format +91XXXXXXXXXX."""
    digits = re.sub(r"\D", "", raw_mobile or "")
    if len(digits) == 10:
        normalized = f"+91{digits}"
    elif len(digits) == 12 and digits.startswith("91"):
        normalized = f"+{digits}"
    else:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Enter a valid 10-digit Indian mobile number (+91).",
        )
    if not INDIAN_MOBILE_REGEX.match(normalized):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Indian mobile numbers must start with 6, 7, 8, or 9.",
        )
    return normalized


def normalize_email(raw_email: str) -> str:
    cleaned = (raw_email or "").strip().lower()
    if not cleaned or len(cleaned) > 140 or not EMAIL_REGEX.match(cleaned):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Enter a valid email address.",
        )
    return cleaned


def hash_password(plain_password: str) -> str:
    if len(plain_password) < 8:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password must be at least 8 characters long.",
        )
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def generate_otp_code() -> str:
    """Generate a cryptographically secure 6-digit Email OTP."""
    return f"{secrets.randbelow(900000) + 100000:06d}"


def hash_email_otp(email: str, purpose: OTPPurpose, code: str) -> str:
    """Compute an HMAC-SHA256 digest bound to email and purpose."""
    payload = f"{email.lower()}:{purpose}:{code}".encode("utf-8")
    return hmac.new(_get_otp_hmac_secret(), payload, hashlib.sha256).hexdigest()


def constant_time_email_otp_equals(expected_hash: str, email: str, purpose: OTPPurpose, code: str) -> bool:
    candidate_hash = hash_email_otp(email, purpose, code)
    return hmac.compare_digest(expected_hash, candidate_hash)


def create_access_token(user_row: dict[str, Any]) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_row["id"]),
        "role": user_row["role"],
        "is_approved": bool(user_row["is_approved"]),
        "full_name": user_row["full_name"],
        "batch_code": user_row["batch_code"],
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=JWT_EXPIRY_HOURS)).timestamp()),
    }
    return jwt.encode(payload, _get_jwt_secret(), algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    try:
        return jwt.decode(token, _get_jwt_secret(), algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired. Please sign in again.") from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authentication token.") from exc


# -----------------------------------------------------------------------------
# Zero-Cost Email OTP Delivery Providers (Supabase Free Email / ConsoleDev)
# -----------------------------------------------------------------------------
class EmailOTPProvider(abc.ABC):
    @abc.abstractmethod
    async def send_email_otp(self, email: str, otp_code: str, purpose: OTPPurpose) -> None:
        """Dispatch a free Email OTP via Supabase Auth or log in local dev."""


class SupabaseEmailOTPProvider(EmailOTPProvider):
    """Triggers Supabase's built-in free email OTP delivery."""

    async def send_email_otp(self, email: str, otp_code: str, purpose: OTPPurpose) -> None:
        sb = get_supabase_admin()
        try:
            if purpose == "RESET_PASSWORD":
                sb.auth.reset_password_for_email(email)
            else:
                sb.auth.sign_in_with_otp({"email": email})
        except Exception as exc:
            logger.error("Supabase Email OTP dispatch failed: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Unable to send Email OTP right now. Please try Admin Approval Only or retry shortly.",
            ) from exc


class ConsoleDevEmailOTPProvider(EmailOTPProvider):
    """Local development fallback provider that logs masked email OTP."""

    async def send_email_otp(self, email: str, otp_code: str, purpose: OTPPurpose) -> None:
        local_part, _, domain = email.partition("@")
        masked = f"{local_part[:2]}***@{domain}"
        logger.warning("[DEV EMAIL OTP] Purpose=%s To=%s Code=%s", purpose, masked, otp_code)


def get_email_otp_provider() -> EmailOTPProvider:
    provider_name = os.getenv("EMAIL_OTP_PROVIDER", "supabase").strip().lower()
    if provider_name == "supabase":
        return SupabaseEmailOTPProvider()
    return ConsoleDevEmailOTPProvider()


# -----------------------------------------------------------------------------
# FastAPI Auth & RBAC Dependencies
# -----------------------------------------------------------------------------
async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict[str, Any]:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")

    claims = decode_access_token(credentials.credentials)
    user_id = claims.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject.")

    sb = get_supabase_admin()
    result = (
        sb.table("app_users")
        .select("id, full_name, batch_code, mobile_number, email, role, is_approved, approval_status, otp_verified")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )
    rows = result.data or []
    if not rows:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account not found.")
    return rows[0]


async def require_committee_or_admin(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    if not user.get("is_approved") or user.get("role") not in ("COMMITTEE", "ADMIN"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Approved Committee or Admin access is required.",
        )
    return user


async def require_admin(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    if not user.get("is_approved") or user.get("role") != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Approved Admin privileges are required for this action.",
        )
    return user
