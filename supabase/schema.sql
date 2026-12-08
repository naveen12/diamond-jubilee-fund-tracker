-- =============================================================================
-- School Diamond Jubilee Fund Management (1966-2026)
-- Supabase PostgreSQL Schema, Seed Batches, Triggers, Storage & Strict RLS
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. STANDARDIZED 10TH-STANDARD BATCHES (1966-1967 through 2025-2026)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.batches (
  batch_code   TEXT PRIMARY KEY,
  start_year   INTEGER NOT NULL UNIQUE CHECK (start_year BETWEEN 1966 AND 2025),
  end_year     INTEGER NOT NULL UNIQUE CHECK (end_year = start_year + 1),
  goal_amount  NUMERIC(12, 2) NOT NULL DEFAULT 40000 CHECK (goal_amount > 0),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.batches (batch_code, start_year, end_year, goal_amount)
SELECT
  (y::TEXT || '-' || (y + 1)::TEXT) AS batch_code,
  y AS start_year,
  (y + 1) AS end_year,
  CASE
    WHEN y = 2002 THEN 60000
    WHEN y = 1998 THEN 55000
    WHEN y = 2005 THEN 50000
    WHEN y IN (1995, 2010) THEN 45000
    ELSE 40000
  END AS goal_amount
FROM generate_series(1966, 2025) AS y
ON CONFLICT (batch_code) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. COMMITTEE & ADMIN USERS (Zero-Cost Admin Approval & Free Email OTP Gated)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_users (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id     UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name        TEXT NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 100),
  batch_code       TEXT NOT NULL REFERENCES public.batches(batch_code),
  mobile_number    TEXT NOT NULL UNIQUE CHECK (mobile_number ~ '^\+91[6-9][0-9]{9}$'),
  email            TEXT UNIQUE CHECK (email IS NULL OR email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  password_hash    TEXT NOT NULL,
  otp_channel      TEXT NOT NULL DEFAULT 'ADMIN_APPROVAL' CHECK (otp_channel IN ('ADMIN_APPROVAL', 'EMAIL_OTP')),
  otp_verified     BOOLEAN NOT NULL DEFAULT FALSE,
  role             TEXT NOT NULL DEFAULT 'COMMITTEE' CHECK (role IN ('COMMITTEE', 'ADMIN')),
  is_approved      BOOLEAN NOT NULL DEFAULT FALSE,
  approval_status  TEXT NOT NULL DEFAULT 'PENDING' CHECK (approval_status IN ('PENDING', 'APPROVED', 'DECLINED')),
  approved_by      UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_users_approval ON public.app_users (approval_status, is_approved);
CREATE INDEX IF NOT EXISTS idx_app_users_auth_uid ON public.app_users (auth_user_id);
CREATE INDEX IF NOT EXISTS idx_app_users_email ON public.app_users (lower(email));

-- -----------------------------------------------------------------------------
-- 3. FREE EMAIL OTP VERIFICATIONS (HMAC-SHA256 Hashed, Short TTL, Max 5 Attempts)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.otp_verifications (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email          TEXT NOT NULL CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  mobile_number  TEXT CHECK (mobile_number IS NULL OR mobile_number ~ '^\+91[6-9][0-9]{9}$'),
  channel        TEXT NOT NULL DEFAULT 'EMAIL_OTP' CHECK (channel IN ('EMAIL_OTP')),
  purpose        TEXT NOT NULL CHECK (purpose IN ('REGISTER', 'RESET_PASSWORD')),
  otp_hash       TEXT NOT NULL,
  attempts       INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0 AND attempts <= 5),
  expires_at     TIMESTAMPTZ NOT NULL,
  used_at        TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_email_purpose ON public.otp_verifications (lower(email), purpose, created_at DESC);

-- -----------------------------------------------------------------------------
-- 4. CONTRIBUTIONS (Inflow: Fixed ₹1,000 MEMBERSHIP or Variable DONATION)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contributions (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contribution_type  TEXT NOT NULL CHECK (contribution_type IN ('MEMBERSHIP', 'DONATION')),
  batch_code         TEXT NOT NULL REFERENCES public.batches(batch_code),
  alumnus_name       TEXT NOT NULL CHECK (char_length(trim(alumnus_name)) BETWEEN 2 AND 120),
  alumnus_phone      TEXT NOT NULL CHECK (char_length(trim(alumnus_phone)) BETWEEN 10 AND 20),
  amount             NUMERIC(12, 2) NOT NULL CHECK (
    (contribution_type = 'MEMBERSHIP' AND amount = 1000)
    OR (contribution_type = 'DONATION' AND amount >= 1 AND amount <= 10000000)
  ),
  payment_mode       TEXT NOT NULL CHECK (payment_mode IN ('UPI', 'Cash', 'Bank Transfer')),
  txn_ref            TEXT NOT NULL CHECK (char_length(trim(txn_ref)) BETWEEN 2 AND 64),
  contribution_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  pending_delete     BOOLEAN NOT NULL DEFAULT FALSE,
  flag_note          TEXT,
  created_by         UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  created_by_name    TEXT NOT NULL DEFAULT 'Committee Member',
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contributions_batch ON public.contributions (batch_code);
CREATE INDEX IF NOT EXISTS idx_contributions_type ON public.contributions (contribution_type);
CREATE INDEX IF NOT EXISTS idx_contributions_date ON public.contributions (contribution_date DESC);

-- -----------------------------------------------------------------------------
-- 5. EXPENSES (Outflow + Supabase Storage Receipt Reference)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expenses (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title           TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 160),
  category        TEXT NOT NULL CHECK (
    category IN (
      'Stage & Sound',
      'Catering',
      'Mementos & Printing',
      'Guest Hospitality',
      'Logistics',
      'Misc'
    )
  ),
  vendor          TEXT NOT NULL CHECK (char_length(trim(vendor)) BETWEEN 2 AND 140),
  amount          NUMERIC(12, 2) NOT NULL CHECK (amount >= 1 AND amount <= 10000000),
  expense_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  paid_by         TEXT NOT NULL CHECK (char_length(trim(paid_by)) BETWEEN 2 AND 120),
  invoice_number  TEXT NOT NULL CHECK (char_length(trim(invoice_number)) BETWEEN 2 AND 64),
  receipt_path    TEXT,
  receipt_url     TEXT,
  pending_delete  BOOLEAN NOT NULL DEFAULT FALSE,
  created_by      UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_category ON public.expenses (category);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses (expense_date DESC);

-- -----------------------------------------------------------------------------
-- 6. DELETION REQUESTS (Committee Maker -> Admin Checker Workflow)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.deletion_requests (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_type         TEXT NOT NULL CHECK (entry_type IN ('CONTRIBUTION', 'EXPENSE')),
  entry_id           UUID NOT NULL,
  entry_summary      TEXT NOT NULL CHECK (char_length(trim(entry_summary)) BETWEEN 3 AND 200),
  counterparty_name  TEXT NOT NULL CHECK (char_length(trim(counterparty_name)) BETWEEN 2 AND 160),
  reason             TEXT NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 400),
  requested_by       UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  requested_by_name  TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  reviewed_by        UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  reviewed_at        TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deletion_requests_status ON public.deletion_requests (status, created_at DESC);

-- -----------------------------------------------------------------------------
-- 7. HELPER FUNCTIONS, TRIGGERS & ATOMIC ADMIN APPROVAL RPCs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mask_phone(raw_phone TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  digits TEXT;
  last10 TEXT;
BEGIN
  digits := regexp_replace(COALESCE(raw_phone, ''), '[^0-9]', '', 'g');
  IF char_length(digits) >= 10 THEN
    last10 := right(digits, 10);
    RETURN left(last10, 2) || 'XXXX' || right(last10, 4);
  ELSIF char_length(digits) >= 4 THEN
    RETURN left(digits, 2) || 'XXXX' || right(digits, 2);
  END IF;
  RETURN '98XXXX0000';
END;
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_membership_amount()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.contribution_type = 'MEMBERSHIP' THEN
    NEW.amount := 1000;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.flag_entry_pending_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.entry_type = 'CONTRIBUTION' THEN
    UPDATE public.contributions
       SET pending_delete = TRUE,
           flag_note = NEW.reason,
           updated_at = NOW()
     WHERE id = NEW.entry_id;
  ELSIF NEW.entry_type = 'EXPENSE' THEN
    UPDATE public.expenses
       SET pending_delete = TRUE,
           updated_at = NOW()
     WHERE id = NEW.entry_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_app_users_updated_at ON public.app_users;
CREATE TRIGGER trg_app_users_updated_at
  BEFORE UPDATE ON public.app_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_contributions_updated_at ON public.contributions;
CREATE TRIGGER trg_contributions_updated_at
  BEFORE UPDATE ON public.contributions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_contributions_membership_fixed ON public.contributions;
CREATE TRIGGER trg_contributions_membership_fixed
  BEFORE INSERT OR UPDATE ON public.contributions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_membership_amount();

DROP TRIGGER IF EXISTS trg_expenses_updated_at ON public.expenses;
CREATE TRIGGER trg_expenses_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_deletion_requests_updated_at ON public.deletion_requests;
CREATE TRIGGER trg_deletion_requests_updated_at
  BEFORE UPDATE ON public.deletion_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_flag_pending_delete ON public.deletion_requests;
CREATE TRIGGER trg_flag_pending_delete
  AFTER INSERT ON public.deletion_requests
  FOR EACH ROW EXECUTE FUNCTION public.flag_entry_pending_delete();

-- Role helper functions for RLS (supports Supabase Auth uid)
CREATE OR REPLACE FUNCTION public.is_approved_committee_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.app_users u
     WHERE (u.auth_user_id = auth.uid() OR u.id = auth.uid())
       AND u.is_approved = TRUE
       AND u.role IN ('COMMITTEE', 'ADMIN')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.app_users u
     WHERE (u.auth_user_id = auth.uid() OR u.id = auth.uid())
       AND u.is_approved = TRUE
       AND u.role = 'ADMIN'
  );
$$;

-- Atomic Admin Deletion Execution RPC (invoked by FastAPI service role or Admin)
CREATE OR REPLACE FUNCTION public.approve_deletion_request(p_request_id UUID, p_admin_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.deletion_requests%ROWTYPE;
BEGIN
  SELECT * INTO v_req
    FROM public.deletion_requests
   WHERE id = p_request_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deletion request not found';
  END IF;

  IF v_req.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Deletion request is already %', v_req.status;
  END IF;

  IF v_req.entry_type = 'CONTRIBUTION' THEN
    DELETE FROM public.contributions WHERE id = v_req.entry_id;
  ELSIF v_req.entry_type = 'EXPENSE' THEN
    DELETE FROM public.expenses WHERE id = v_req.entry_id;
  END IF;

  UPDATE public.deletion_requests
     SET status = 'APPROVED',
         reviewed_by = p_admin_id,
         reviewed_at = NOW(),
         updated_at = NOW()
   WHERE id = p_request_id;

  RETURN jsonb_build_object(
    'request_id', p_request_id,
    'entry_type', v_req.entry_type,
    'entry_id', v_req.entry_id,
    'status', 'APPROVED'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_deletion_request(p_request_id UUID, p_admin_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.deletion_requests%ROWTYPE;
BEGIN
  SELECT * INTO v_req
    FROM public.deletion_requests
   WHERE id = p_request_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deletion request not found';
  END IF;

  IF v_req.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Deletion request is already %', v_req.status;
  END IF;

  IF v_req.entry_type = 'CONTRIBUTION' THEN
    UPDATE public.contributions
       SET pending_delete = FALSE,
           flag_note = NULL,
           updated_at = NOW()
     WHERE id = v_req.entry_id;
  ELSIF v_req.entry_type = 'EXPENSE' THEN
    UPDATE public.expenses
       SET pending_delete = FALSE,
           updated_at = NOW()
     WHERE id = v_req.entry_id;
  END IF;

  UPDATE public.deletion_requests
     SET status = 'REJECTED',
         reviewed_by = p_admin_id,
         reviewed_at = NOW(),
         updated_at = NOW()
   WHERE id = p_request_id;

  RETURN jsonb_build_object(
    'request_id', p_request_id,
    'entry_type', v_req.entry_type,
    'entry_id', v_req.entry_id,
    'status', 'REJECTED'
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 8. PUBLIC MASKED VIEWS (Zero Phone PII Exposed to Anonymous Public Users)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.public_contributions AS
SELECT
  id,
  contribution_type,
  batch_code,
  alumnus_name,
  public.mask_phone(alumnus_phone) AS masked_phone,
  amount,
  payment_mode,
  txn_ref,
  contribution_date,
  pending_delete,
  created_by_name,
  created_at
FROM public.contributions;

CREATE OR REPLACE VIEW public.public_fund_kpis AS
SELECT
  COALESCE(SUM(CASE WHEN contribution_type = 'MEMBERSHIP' THEN amount ELSE 0 END), 0) AS memberships_total,
  COUNT(*) FILTER (WHERE contribution_type = 'MEMBERSHIP')                            AS memberships_count,
  COALESCE(SUM(CASE WHEN contribution_type = 'DONATION' THEN amount ELSE 0 END), 0)   AS donations_total,
  COUNT(*) FILTER (WHERE contribution_type = 'DONATION')                              AS donations_count,
  COALESCE((SELECT SUM(amount) FROM public.expenses), 0)                              AS expenses_total,
  (SELECT COUNT(*) FROM public.expenses)                                              AS expenses_count,
  COALESCE(SUM(amount), 0) - COALESCE((SELECT SUM(amount) FROM public.expenses), 0)   AS net_balance
FROM public.contributions;

CREATE OR REPLACE VIEW public.public_batch_leaderboard AS
SELECT
  b.batch_code,
  b.goal_amount,
  COUNT(c.id) FILTER (WHERE c.contribution_type = 'MEMBERSHIP')                            AS members_count,
  COALESCE(SUM(CASE WHEN c.contribution_type = 'MEMBERSHIP' THEN c.amount ELSE 0 END), 0)  AS memberships_total,
  COALESCE(SUM(CASE WHEN c.contribution_type = 'DONATION' THEN c.amount ELSE 0 END), 0)    AS donations_total,
  COALESCE(SUM(c.amount), 0)                                                               AS combined_total
FROM public.batches b
LEFT JOIN public.contributions c ON c.batch_code = b.batch_code
GROUP BY b.batch_code, b.goal_amount
ORDER BY combined_total DESC, b.start_year DESC;

GRANT SELECT ON public.batches TO anon, authenticated;
GRANT SELECT ON public.public_contributions TO anon, authenticated;
GRANT SELECT ON public.public_fund_kpis TO anon, authenticated;
GRANT SELECT ON public.public_batch_leaderboard TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 9. STRICT ROW-LEVEL SECURITY (RLS) POLICIES
-- -----------------------------------------------------------------------------
ALTER TABLE public.batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deletion_requests ENABLE ROW LEVEL SECURITY;

-- Batches: public read-only
DROP POLICY IF EXISTS "batches_public_read" ON public.batches;
CREATE POLICY "batches_public_read"
  ON public.batches FOR SELECT
  USING (TRUE);

-- App Users: self read or Admin full management; never exposed to anon
DROP POLICY IF EXISTS "app_users_self_or_admin_read" ON public.app_users;
CREATE POLICY "app_users_self_or_admin_read"
  ON public.app_users FOR SELECT
  TO authenticated
  USING (auth_user_id = auth.uid() OR id = auth.uid() OR public.is_approved_admin());

DROP POLICY IF EXISTS "app_users_admin_update" ON public.app_users;
CREATE POLICY "app_users_admin_update"
  ON public.app_users FOR UPDATE
  TO authenticated
  USING (public.is_approved_admin())
  WITH CHECK (public.is_approved_admin());

-- OTP Verifications: service_role only (zero client-side direct access)
DROP POLICY IF EXISTS "otp_service_only" ON public.otp_verifications;
CREATE POLICY "otp_service_only"
  ON public.otp_verifications FOR ALL
  USING (FALSE)
  WITH CHECK (FALSE);

-- Contributions:
-- Raw table SELECT (contains unmasked phone) ONLY for approved Committee/Admin.
-- Public users read masked data via public.public_contributions view.
DROP POLICY IF EXISTS "contributions_committee_admin_read" ON public.contributions;
CREATE POLICY "contributions_committee_admin_read"
  ON public.contributions FOR SELECT
  TO authenticated
  USING (public.is_approved_committee_or_admin());

DROP POLICY IF EXISTS "contributions_committee_admin_insert" ON public.contributions;
CREATE POLICY "contributions_committee_admin_insert"
  ON public.contributions FOR INSERT
  TO authenticated
  WITH CHECK (public.is_approved_committee_or_admin());

DROP POLICY IF EXISTS "contributions_committee_admin_update" ON public.contributions;
CREATE POLICY "contributions_committee_admin_update"
  ON public.contributions FOR UPDATE
  TO authenticated
  USING (public.is_approved_committee_or_admin())
  WITH CHECK (public.is_approved_committee_or_admin());

-- Direct DELETE strictly restricted to approved Admins (Committee must use deletion_requests)
DROP POLICY IF EXISTS "contributions_admin_delete" ON public.contributions;
CREATE POLICY "contributions_admin_delete"
  ON public.contributions FOR DELETE
  TO authenticated
  USING (public.is_approved_admin());

-- Expenses: Public transparent read; Committee/Admin Insert & Update; Admin-only Delete
DROP POLICY IF EXISTS "expenses_public_read" ON public.expenses;
CREATE POLICY "expenses_public_read"
  ON public.expenses FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "expenses_committee_admin_insert" ON public.expenses;
CREATE POLICY "expenses_committee_admin_insert"
  ON public.expenses FOR INSERT
  TO authenticated
  WITH CHECK (public.is_approved_committee_or_admin());

DROP POLICY IF EXISTS "expenses_committee_admin_update" ON public.expenses;
CREATE POLICY "expenses_committee_admin_update"
  ON public.expenses FOR UPDATE
  TO authenticated
  USING (public.is_approved_committee_or_admin())
  WITH CHECK (public.is_approved_committee_or_admin());

DROP POLICY IF EXISTS "expenses_admin_delete" ON public.expenses;
CREATE POLICY "expenses_admin_delete"
  ON public.expenses FOR DELETE
  TO authenticated
  USING (public.is_approved_admin());

-- Deletion Requests: Committee can create & read own; Admin can read/update/delete all
DROP POLICY IF EXISTS "deletion_requests_read" ON public.deletion_requests;
CREATE POLICY "deletion_requests_read"
  ON public.deletion_requests FOR SELECT
  TO authenticated
  USING (
    public.is_approved_admin()
    OR (public.is_approved_committee_or_admin() AND requested_by = auth.uid())
  );

DROP POLICY IF EXISTS "deletion_requests_committee_insert" ON public.deletion_requests;
CREATE POLICY "deletion_requests_committee_insert"
  ON public.deletion_requests FOR INSERT
  TO authenticated
  WITH CHECK (public.is_approved_committee_or_admin() AND status = 'PENDING');

DROP POLICY IF EXISTS "deletion_requests_admin_update" ON public.deletion_requests;
CREATE POLICY "deletion_requests_admin_update"
  ON public.deletion_requests FOR UPDATE
  TO authenticated
  USING (public.is_approved_admin())
  WITH CHECK (public.is_approved_admin());

-- -----------------------------------------------------------------------------
-- 10. SUPABASE STORAGE BUCKET (`receipts`) + STRICT POLICIES
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'receipts',
  'receipts',
  TRUE,
  5242880, -- 5 MB max per bill photo
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "receipts_public_read" ON storage.objects;
CREATE POLICY "receipts_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'receipts');

DROP POLICY IF EXISTS "receipts_committee_admin_upload" ON storage.objects;
CREATE POLICY "receipts_committee_admin_upload"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'receipts'
    AND public.is_approved_committee_or_admin()
  );

DROP POLICY IF EXISTS "receipts_admin_delete" ON storage.objects;
CREATE POLICY "receipts_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'receipts'
    AND public.is_approved_admin()
  );

-- -----------------------------------------------------------------------------
-- 11. APPLICATION BRANDING & FUND CONFIGURATION SETTINGS (Admin-Only Writes)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_settings (
  id                TEXT PRIMARY KEY DEFAULT 'branding' CHECK (id = 'branding'),
  app_name          TEXT NOT NULL DEFAULT 'Diamond Jubilee Fund (1966-2026)' CHECK (char_length(trim(app_name)) BETWEEN 2 AND 100),
  school_location   TEXT NOT NULL DEFAULT 'Alumni Association • 1966–2026' CHECK (char_length(school_location) <= 140),
  logo_url          TEXT NOT NULL DEFAULT '',
  target_goal       NUMERIC(12, 2) NOT NULL DEFAULT 500000 CHECK (target_goal >= 1000),
  event_date        TEXT NOT NULL DEFAULT '2026-12-20',
  helpline_contact  TEXT NOT NULL DEFAULT '',
  upi_id            TEXT NOT NULL DEFAULT '',
  upi_payee_name    TEXT NOT NULL DEFAULT '',
  bank_details      TEXT NOT NULL DEFAULT '',
  updated_by        UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.contributions
  ADD COLUMN IF NOT EXISTS payment_proof_url TEXT,
  ADD COLUMN IF NOT EXISTS is_anonymous BOOLEAN NOT NULL DEFAULT FALSE;

INSERT INTO public.app_settings (id, app_name, school_location, logo_url, target_goal, event_date)
VALUES (
  'branding',
  'Diamond Jubilee Fund (1966–2026)',
  'Alumni Association • 1966–2026',
  '',
  500000,
  '2026-12-20'
)
ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS trg_app_settings_updated_at ON public.app_settings;
CREATE TRIGGER trg_app_settings_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_settings_public_read" ON public.app_settings;
CREATE POLICY "app_settings_public_read"
  ON public.app_settings FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "app_settings_admin_write" ON public.app_settings;
CREATE POLICY "app_settings_admin_write"
  ON public.app_settings FOR ALL
  TO authenticated
  USING (public.is_approved_admin())
  WITH CHECK (public.is_approved_admin());

-- -----------------------------------------------------------------------------
-- 12. IMMUTABLE AUDIT TRAIL (Committee Append-Only, Admin Read-Only)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action       TEXT NOT NULL CHECK (
    action IN (
      'CREATE', 'UPDATE', 'DELETE', 'REQUEST_DELETE', 'APPROVE_DELETE',
      'REJECT_DELETE', 'APPROVE_SIGNUP', 'DECLINE_SIGNUP', 'UPDATE_BRANDING', 'BULK_IMPORT'
    )
  ),
  entity_type  TEXT NOT NULL CHECK (
    entity_type IN ('contribution', 'expense', 'signup', 'branding', 'coordinator', 'work_update')
  ),
  entity_id    TEXT NOT NULL,
  summary      TEXT NOT NULL CHECK (char_length(trim(summary)) BETWEEN 2 AND 180),
  details      TEXT NOT NULL DEFAULT '',
  actor_id     UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  actor_name   TEXT NOT NULL,
  actor_role   TEXT NOT NULL CHECK (actor_role IN ('admin', 'committee')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs (created_at DESC);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit_logs_admin_read" ON public.audit_logs;
CREATE POLICY "audit_logs_admin_read"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.is_approved_admin());

DROP POLICY IF EXISTS "audit_logs_committee_insert" ON public.audit_logs;
CREATE POLICY "audit_logs_committee_insert"
  ON public.audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_approved_committee_or_admin());

-- -----------------------------------------------------------------------------
-- 13. BATCH COORDINATOR DIRECTORY (10th Batch Captains)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.batch_coordinators (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_code        TEXT NOT NULL REFERENCES public.batches(batch_code) ON DELETE RESTRICT,
  coordinator_name  TEXT NOT NULL CHECK (char_length(trim(coordinator_name)) BETWEEN 2 AND 100),
  role_label        TEXT NOT NULL DEFAULT 'Batch Captain' CHECK (char_length(trim(role_label)) BETWEEN 2 AND 60),
  phone             TEXT NOT NULL CHECK (char_length(trim(phone)) BETWEEN 7 AND 24),
  created_by        UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.batch_coordinators ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "batch_coordinators_public_read" ON public.batch_coordinators;
CREATE POLICY "batch_coordinators_public_read"
  ON public.batch_coordinators FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "batch_coordinators_committee_write" ON public.batch_coordinators;
CREATE POLICY "batch_coordinators_committee_write"
  ON public.batch_coordinators FOR INSERT
  TO authenticated
  WITH CHECK (public.is_approved_committee_or_admin());

DROP POLICY IF EXISTS "batch_coordinators_admin_delete" ON public.batch_coordinators;
CREATE POLICY "batch_coordinators_admin_delete"
  ON public.batch_coordinators FOR DELETE
  TO authenticated
  USING (public.is_approved_admin());

-- -----------------------------------------------------------------------------
-- 14. COMPLETED WORKS & EVENT PROGRESS GALLERY (View Mode Photo Updates)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.work_progress_updates (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title           TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 140),
  context         TEXT NOT NULL CHECK (char_length(trim(context)) BETWEEN 3 AND 1000),
  completed_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  category        TEXT NOT NULL DEFAULT 'general' CHECK (
    category IN ('campus', 'stage', 'printing', 'catering', 'logistics', 'general')
  ),
  image_urls      JSONB NOT NULL DEFAULT '[]'::JSONB,
  posted_by       UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  posted_by_name  TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.work_progress_updates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "work_updates_public_read" ON public.work_progress_updates;
CREATE POLICY "work_updates_public_read"
  ON public.work_progress_updates FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "work_updates_committee_insert" ON public.work_progress_updates;
CREATE POLICY "work_updates_committee_insert"
  ON public.work_progress_updates FOR INSERT
  TO authenticated
  WITH CHECK (public.is_approved_committee_or_admin());

DROP POLICY IF EXISTS "work_updates_admin_delete" ON public.work_progress_updates;
CREATE POLICY "work_updates_admin_delete"
  ON public.work_progress_updates FOR DELETE
  TO authenticated
  USING (public.is_approved_admin());



