"""
School Diamond Jubilee Fund Management (1966-2026) — FastAPI Backend
Handles:
  - Zero-cost Committee registration (Admin Approval Only or Free Supabase Email OTP), login & password reset
  - Admin approvals for pending Committee registrations, Admin password resets & atomic deletion execution
  - Expense receipt bill photo uploads to Supabase Storage ('receipts' bucket)
  - On-demand Excel (/api/export/excel) and PDF (/api/export/pdf) audit reports
"""

from __future__ import annotations

import os
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, HTTPException, Response, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from auth_otp import (
    OTP_MAX_ATTEMPTS,
    OTP_TTL_MINUTES,
    OTPPurpose,
    VerificationMode,
    constant_time_email_otp_equals,
    create_access_token,
    generate_otp_code,
    get_current_user,
    get_email_otp_provider,
    get_supabase_admin,
    hash_email_otp,
    hash_password,
    normalize_email,
    normalize_indian_mobile,
    require_admin,
    require_committee_or_admin,
    verify_password,
)
from report_generator import build_excel_report, build_pdf_report

load_dotenv()

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5173").split(",")
    if origin.strip()
]

ALLOWED_RECEIPT_MIMES = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}
MAX_RECEIPT_BYTES = 5 * 1024 * 1024  # 5 MB
BATCH_REGEX = re.compile(r"^(196[6-9]|19[7-9]\d|20[0-1]\d|202[0-5])-(196[7-9]|19[7-9]\d|20[0-1]\d|202[0-6])$")

app = FastAPI(
    title="Diamond Jubilee Fund (1966-2026) API",
    version="1.0.0",
    docs_url="/api/docs",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


# -----------------------------------------------------------------------------
# Request Schemas
# -----------------------------------------------------------------------------
class SendEmailOTPRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=140)
    purpose: OTPPurpose = "REGISTER"


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    batch_code: str = Field(..., min_length=9, max_length=9)
    mobile_number: str = Field(..., min_length=10, max_length=20)
    email: str | None = Field(default=None, max_length=140)
    password: str = Field(..., min_length=8, max_length=128)
    verification_mode: VerificationMode = "ADMIN_APPROVAL"
    otp_code: str | None = Field(default=None, max_length=6)


class LoginRequest(BaseModel):
    mobile_number: str = Field(..., min_length=10, max_length=20)
    password: str = Field(..., min_length=1, max_length=128)


class ForgotPasswordEmailResetRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=140)
    otp_code: str = Field(..., min_length=6, max_length=6, pattern=r"^\d{6}$")
    new_password: str = Field(..., min_length=8, max_length=128)


class AdminResetPasswordRequest(BaseModel):
    new_password: str = Field(..., min_length=8, max_length=128)


class BrandingUpdateRequest(BaseModel):
    app_name: str = Field(..., min_length=2, max_length=100)
    school_location: str = Field(default="", max_length=140)
    logo_url: str = Field(default="", max_length=350000)
    target_goal: float = Field(default=500000, ge=1000, le=1000000000)
    event_date: str = Field(default="", max_length=20)
    helpline_contact: str = Field(default="", max_length=80)
    upi_id: str = Field(default="", max_length=100)
    upi_payee_name: str = Field(default="", max_length=100)
    bank_details: str = Field(default="", max_length=240)


# -----------------------------------------------------------------------------
# Internal Free Email OTP Verification Helper
# -----------------------------------------------------------------------------
def _verify_and_consume_email_otp(email: str, purpose: OTPPurpose, otp_code: str) -> None:
    sb = get_supabase_admin()
    now = datetime.now(timezone.utc)

    # First verify via Supabase Auth built-in OTP if configured, otherwise check local HMAC table
    if os.getenv("EMAIL_OTP_PROVIDER", "supabase").strip().lower() == "supabase":
        try:
            otp_type = "recovery" if purpose == "RESET_PASSWORD" else "email"
            sb.auth.verify_otp({"email": email, "token": otp_code, "type": otp_type})
            return
        except Exception:
            # Fall back to local otp_verifications table check
            pass

    resp = (
        sb.table("otp_verifications")
        .select("*")
        .eq("email", email)
        .eq("purpose", purpose)
        .is_("used_at", "null")
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    rows = resp.data or []
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active Email OTP found. Please request a fresh 6-digit email code.",
        )

    record = rows[0]
    expires_at = datetime.fromisoformat(record["expires_at"].replace("Z", "+00:00"))
    if now > expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This Email OTP has expired. Please request a new code.",
        )

    attempts = int(record.get("attempts", 0))
    if attempts >= OTP_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed OTP attempts. Please request a fresh email code.",
        )

    if not constant_time_email_otp_equals(record["otp_hash"], email, purpose, otp_code):
        sb.table("otp_verifications").update({"attempts": attempts + 1}).eq("id", record["id"]).execute()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid 6-digit Email OTP code.",
        )

    sb.table("otp_verifications").update({"used_at": now.isoformat()}).eq("id", record["id"]).execute()


# -----------------------------------------------------------------------------
# Health Check
# -----------------------------------------------------------------------------
@app.get("/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "diamond-jubilee-fund-api"}


# -----------------------------------------------------------------------------
# Zero-Cost Auth Routes (Admin Approval Only & Free Supabase Email OTP)
# -----------------------------------------------------------------------------
@app.post("/api/auth/otp/send")
async def send_email_otp(payload: SendEmailOTPRequest) -> dict[str, Any]:
    email = normalize_email(payload.email)
    sb = get_supabase_admin()
    now = datetime.now(timezone.utc)

    # 30s cooldown to mitigate email flooding
    recent = (
        sb.table("otp_verifications")
        .select("created_at")
        .eq("email", email)
        .eq("purpose", payload.purpose)
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    if recent.data:
        last_sent = datetime.fromisoformat(recent.data[0]["created_at"].replace("Z", "+00:00"))
        if (now - last_sent).total_seconds() < 30:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Please wait 30 seconds before requesting another Email OTP.",
            )

    if payload.purpose == "RESET_PASSWORD":
        user_exists = sb.table("app_users").select("id").eq("email", email).limit(1).execute().data
        # Uniform response avoids user enumeration
        if not user_exists:
            return {
                "sent": True,
                "channel": "EMAIL_OTP",
                "message": "If this email is registered, a free 6-digit verification code has been sent.",
            }

    otp_code = generate_otp_code()
    otp_digest = hash_email_otp(email, payload.purpose, otp_code)
    expires_at = (now + timedelta(minutes=OTP_TTL_MINUTES)).isoformat()

    sb.table("otp_verifications").insert(
        {
            "email": email,
            "channel": "EMAIL_OTP",
            "purpose": payload.purpose,
            "otp_hash": otp_digest,
            "attempts": 0,
            "expires_at": expires_at,
        }
    ).execute()

    provider = get_email_otp_provider()
    await provider.send_email_otp(email, otp_code, payload.purpose)

    return {
        "sent": True,
        "channel": "EMAIL_OTP",
        "expires_in_seconds": OTP_TTL_MINUTES * 60,
        "message": "Free 6-digit verification code sent to your email address.",
    }


@app.post("/api/auth/register", status_code=status.HTTP_201_CREATED)
async def register_committee_member(payload: RegisterRequest) -> dict[str, Any]:
    mobile = normalize_indian_mobile(payload.mobile_number)
    if not BATCH_REGEX.match(payload.batch_code):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Select a valid 10th-standard batch between 1966-1967 and 2025-2026.",
        )

    cleaned_email: str | None = None
    if payload.email and payload.email.strip():
        cleaned_email = normalize_email(payload.email)

    otp_verified = False
    if payload.verification_mode == "EMAIL_OTP":
        if not cleaned_email:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Email address is required for Free Email OTP verification.",
            )
        if not payload.otp_code or not re.match(r"^\d{6}$", payload.otp_code):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Enter the 6-digit Email OTP code.",
            )
        _verify_and_consume_email_otp(cleaned_email, "REGISTER", payload.otp_code)
        otp_verified = True

    sb = get_supabase_admin()
    existing = sb.table("app_users").select("id").eq("mobile_number", mobile).limit(1).execute().data
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this mobile number already exists.",
        )

    if cleaned_email:
        existing_email = sb.table("app_users").select("id").eq("email", cleaned_email).limit(1).execute().data
        if existing_email:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email address already exists.",
            )

    pw_hash = hash_password(payload.password)
    inserted = (
        sb.table("app_users")
        .insert(
            {
                "full_name": payload.full_name.strip(),
                "batch_code": payload.batch_code,
                "mobile_number": mobile,
                "email": cleaned_email,
                "password_hash": pw_hash,
                "otp_channel": payload.verification_mode,
                "otp_verified": otp_verified,
                "role": "COMMITTEE",
                "is_approved": False,
                "approval_status": "PENDING",
            }
        )
        .execute()
    )
    user_row = (inserted.data or [{}])[0]

    return {
        "id": user_row.get("id"),
        "full_name": user_row.get("full_name"),
        "batch_code": user_row.get("batch_code"),
        "role": "COMMITTEE",
        "is_approved": False,
        "approval_status": "PENDING",
        "message": (
            "Email verified! Your account awaits Admin approval before sign-in."
            if otp_verified
            else "Registration submitted! Your account stays inactive until an Admin verifies and approves you."
        ),
    }


@app.post("/api/auth/login")
async def login(payload: LoginRequest) -> dict[str, Any]:
    mobile = normalize_indian_mobile(payload.mobile_number)
    sb = get_supabase_admin()

    resp = sb.table("app_users").select("*").eq("mobile_number", mobile).limit(1).execute()
    rows = resp.data or []
    if not rows or not verify_password(payload.password, rows[0]["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid mobile number or password.",
        )

    user_row = rows[0]
    if not user_row.get("is_approved"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your Committee registration is awaiting Admin verification and approval.",
        )

    token = create_access_token(user_row)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user_row["id"],
            "full_name": user_row["full_name"],
            "batch_code": user_row["batch_code"],
            "mobile_number": user_row["mobile_number"],
            "email": user_row.get("email"),
            "role": user_row["role"],
            "is_approved": user_row["is_approved"],
        },
    }


@app.post("/api/auth/forgot-password/reset")
async def forgot_password_email_reset(payload: ForgotPasswordEmailResetRequest) -> dict[str, str]:
    email = normalize_email(payload.email)
    _verify_and_consume_email_otp(email, "RESET_PASSWORD", payload.otp_code)

    sb = get_supabase_admin()
    user_rows = sb.table("app_users").select("id").eq("email", email).limit(1).execute().data
    if not user_rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No account linked to this email.")

    new_hash = hash_password(payload.new_password)
    sb.table("app_users").update({"password_hash": new_hash}).eq("id", user_rows[0]["id"]).execute()
    return {"message": "Password updated via free Email OTP. You may now sign in."}


@app.post("/api/admin/users/{user_id}/reset-password")
async def admin_reset_member_password(
    user_id: str,
    payload: AdminResetPasswordRequest,
    _admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, str]:
    """Zero-cost Admin-assisted password reset after verifying the member via phone."""
    sb = get_supabase_admin()
    new_hash = hash_password(payload.new_password)
    res = sb.table("app_users").update({"password_hash": new_hash}).eq("id", user_id).execute()
    if not res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User account not found.")
    return {"message": "Member password reset successfully."}


@app.get("/api/auth/me")
async def auth_me(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return {"user": user}


# -----------------------------------------------------------------------------
# Admin Approval Workflows (Committee Signups & Atomic Deletion Execution)
# -----------------------------------------------------------------------------
@app.get("/api/admin/approvals")
async def list_pending_approvals(_admin: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    sb = get_supabase_admin()
    signups = (
        sb.table("app_users")
        .select("id, full_name, batch_code, mobile_number, email, otp_channel, otp_verified, approval_status, created_at")
        .eq("approval_status", "PENDING")
        .order("created_at", desc=True)
        .execute()
        .data
        or []
    )
    deletions = (
        sb.table("deletion_requests")
        .select("*")
        .eq("status", "PENDING")
        .order("created_at", desc=True)
        .execute()
        .data
        or []
    )
    return {"pending_signups": signups, "pending_deletions": deletions}


@app.post("/api/admin/signups/{user_id}/approve")
async def approve_committee_signup(
    user_id: str,
    admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    sb = get_supabase_admin()
    res = (
        sb.table("app_users")
        .update({"is_approved": True, "approval_status": "APPROVED", "approved_by": admin["id"]})
        .eq("id", user_id)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User signup not found.")
    return {"status": "APPROVED", "user_id": user_id}


@app.post("/api/admin/signups/{user_id}/decline")
async def decline_committee_signup(
    user_id: str,
    admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    sb = get_supabase_admin()
    res = (
        sb.table("app_users")
        .update({"is_approved": False, "approval_status": "DECLINED", "approved_by": admin["id"]})
        .eq("id", user_id)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User signup not found.")
    return {"status": "DECLINED", "user_id": user_id}


@app.post("/api/admin/deletions/{request_id}/approve")
async def approve_deletion(
    request_id: str,
    admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    """Atomically deletes the flagged contribution/expense and marks the request APPROVED."""
    sb = get_supabase_admin()
    res = sb.rpc(
        "approve_deletion_request",
        {"p_request_id": request_id, "p_admin_id": admin["id"]},
    ).execute()
    return {"result": res.data}


@app.post("/api/admin/deletions/{request_id}/reject")
async def reject_deletion(
    request_id: str,
    admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    """Clears pending_delete on the target record and marks the request REJECTED."""
    sb = get_supabase_admin()
    res = sb.rpc(
        "reject_deletion_request",
        {"p_request_id": request_id, "p_admin_id": admin["id"]},
    ).execute()
    return {"result": res.data}


# -----------------------------------------------------------------------------
# School Branding Settings (Public Read, Admin-Only Update)
# -----------------------------------------------------------------------------
@app.get("/api/settings/branding")
async def get_branding_settings() -> dict[str, Any]:
    sb = get_supabase_admin()
    resp = (
        sb.table("app_settings")
        .select("app_name, school_location, logo_url, target_goal, event_date, helpline_contact, upi_id, upi_payee_name, bank_details, updated_at")
        .eq("id", "branding")
        .limit(1)
        .execute()
    )
    row = (resp.data or [{}])[0]
    return {
        "app_name": row.get("app_name") or "Diamond Jubilee Fund (1966–2026)",
        "school_location": row.get("school_location") or "Alumni Association • 1966–2026",
        "logo_url": row.get("logo_url") or "",
        "target_goal": float(row.get("target_goal") or 500000),
        "event_date": row.get("event_date") or "2026-12-20",
        "helpline_contact": row.get("helpline_contact") or "",
        "upi_id": row.get("upi_id") or "",
        "upi_payee_name": row.get("upi_payee_name") or "",
        "bank_details": row.get("bank_details") or "",
    }


@app.put("/api/admin/settings/branding")
async def update_branding_settings(
    payload: BrandingUpdateRequest,
    admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    logo = payload.logo_url.strip()
    if logo and not (
        logo.startswith("https://")
        or logo.startswith("http://")
        or re.match(r"^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$", logo)
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Logo must be an HTTPS URL or a valid PNG/JPEG/WebP image.",
        )

    upi = payload.upi_id.strip()
    if upi and not re.match(r"^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,64}$", upi):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please enter a valid UPI ID (e.g. jubileefund@sbi).",
        )

    sb = get_supabase_admin()
    res = (
        sb.table("app_settings")
        .upsert(
            {
                "id": "branding",
                "app_name": payload.app_name.strip(),
                "school_location": payload.school_location.strip(),
                "logo_url": logo,
                "target_goal": payload.target_goal,
                "event_date": payload.event_date.strip(),
                "helpline_contact": payload.helpline_contact.strip(),
                "upi_id": upi,
                "upi_payee_name": payload.upi_payee_name.strip(),
                "bank_details": payload.bank_details.strip(),
                "updated_by": admin["id"],
            }
        )
        .execute()
    )
    row = (res.data or [{}])[0]
    return {
        "app_name": row.get("app_name", payload.app_name.strip()),
        "school_location": row.get("school_location", payload.school_location.strip()),
        "logo_url": row.get("logo_url", logo),
        "target_goal": float(row.get("target_goal", payload.target_goal)),
        "event_date": row.get("event_date", payload.event_date.strip()),
        "helpline_contact": row.get("helpline_contact", payload.helpline_contact.strip()),
        "upi_id": row.get("upi_id", upi),
        "upi_payee_name": row.get("upi_payee_name", payload.upi_payee_name.strip()),
        "bank_details": row.get("bank_details", payload.bank_details.strip()),
    }


# -----------------------------------------------------------------------------
# Expense Bill Photo Upload (Supabase Storage `receipts` Bucket)
# -----------------------------------------------------------------------------
@app.post("/api/expenses/upload-receipt")
async def upload_expense_receipt(
    file: UploadFile = File(...),
    _user: dict[str, Any] = Depends(require_committee_or_admin),
) -> dict[str, str]:
    ext = ALLOWED_RECEIPT_MIMES.get(file.content_type or "")
    if not ext:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only JPEG, PNG, and WebP bill receipt images are allowed.",
        )

    raw_bytes = await file.read()
    if len(raw_bytes) == 0 or len(raw_bytes) > MAX_RECEIPT_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Receipt photo must be non-empty and under 5 MB.",
        )

    object_path = f"bills/{datetime.now(timezone.utc).strftime('%Y/%m')}/{uuid.uuid4().hex}.{ext}"
    sb = get_supabase_admin()
    sb.storage.from_("receipts").upload(
        path=object_path,
        file=raw_bytes,
        file_options={"content-type": file.content_type or "image/jpeg", "upsert": "false"},
    )
    public_url = sb.storage.from_("receipts").get_public_url(object_path)
    return {"receipt_path": object_path, "receipt_url": public_url}


# -----------------------------------------------------------------------------
# Public On-Demand Export Endpoints (Excel & PDF Audit Reports)
# -----------------------------------------------------------------------------
@app.get("/api/export/excel")
async def export_excel() -> Response:
    sb = get_supabase_admin()
    data = build_excel_report(sb)
    date_slug = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="Diamond_Jubilee_Fund_{date_slug}.xlsx"'
        },
    )


@app.get("/api/export/pdf")
async def export_pdf() -> Response:
    sb = get_supabase_admin()
    data = build_pdf_report(sb)
    date_slug = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    return Response(
        content=data,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="Diamond_Jubilee_Audit_{date_slug}.pdf"'
        },
    )
