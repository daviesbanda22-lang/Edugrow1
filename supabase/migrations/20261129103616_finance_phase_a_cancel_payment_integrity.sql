/*
# Finance Phase A: atomic payment cancellation and transaction integrity

## Plain-English summary
Payments can now only be cancelled through a single, server-side `cancel_payment` function that
checks the administrator, locks the payment, records who cancelled it, when and why, restores the
charge balances and writes the audit entry, all in one transaction. Payment status changes are
guarded by the database so a cancelled payment can never be reactivated. Browser roles can still
read financial records but can no longer edit or delete payments, allocations or receipts directly.

## 1. Modified tables
- `payments`: new nullable columns (additive, existing rows untouched)
  - `cancelled_by` (uuid, references profiles, set null if the profile is deleted)
  - `cancelled_at` (timestamptz)
  - `cancellation_reason` (text)

## 2. New / replaced functions
- `cancel_payment(p_school_id uuid, p_payment_id uuid, p_reason text) returns jsonb`
  SECURITY DEFINER, empty search_path. Requires auth.uid(), school admin of `p_school_id`,
  reason 5-500 characters, payment of that school locked FOR UPDATE, status `confirmed`.
  Sets status/cancelled_* and inserts `payment.cancelled` into audit_logs in the same transaction.
  EXECUTE: authenticated only.
- `recalculate_student_charge_balance()` (existing trigger function, replaced in place)
  - still counts only allocations of `confirmed` payments
  - locks affected charges in ascending id order (same order as record_payment)
  - never changes waived charges (status and balance preserved)
  - raises an error instead of silently clamping when confirmed allocations exceed a charge
- `enforce_payment_integrity()` BEFORE INSERT/UPDATE trigger on payments
  - new payments must be pending or confirmed, without cancellation details
  - allowed transitions: pending->confirmed, pending->cancelled, confirmed->cancelled
  - cancelled is final; school, student and amount are immutable
  - cancellation requires cancelled_by, cancelled_at and a reason
  - a pending payment allocated to a waived charge cannot be confirmed
- `normalize_new_student_charge()` BEFORE INSERT trigger on student_charges
  - a new non-waived charge always starts with balance = amount and status pending

## 3. Security changes (grants)
- anon: all privileges revoked on payments, payment_allocations, receipts, student_charges, audit_logs.
- authenticated:
  - payments, payment_allocations, receipts: SELECT only (writes go through record_payment / cancel_payment)
  - student_charges: SELECT, INSERT (charge generation); no UPDATE/DELETE/TRUNCATE
  - audit_logs: SELECT, INSERT; no UPDATE/DELETE/TRUNCATE
- RLS remains enabled; no policies were removed or changed.

## 4. Important notes
1. No existing records are modified. Existing payments are all confirmed and balances match confirmed allocations.
2. record_payment (F1 locking) and receipt_counters (F4 numbering) are unchanged.
3. The existing balance trigger is replaced in place; no second recalculation trigger is added.
*/

ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS cancelled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS cancellation_reason text;

CREATE OR REPLACE FUNCTION public.recalculate_student_charge_balance()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE
  v_charge_ids uuid[];
BEGIN
  IF TG_TABLE_NAME = 'payment_allocations' THEN
    IF TG_OP = 'INSERT' THEN
      v_charge_ids := ARRAY[NEW.student_charge_id];
    ELSIF TG_OP = 'DELETE' THEN
      v_charge_ids := ARRAY[OLD.student_charge_id];
    ELSE
      v_charge_ids := ARRAY[NEW.student_charge_id, OLD.student_charge_id];
    END IF;
  ELSE
    SELECT array_agg(pa.student_charge_id) INTO v_charge_ids
    FROM public.payment_allocations pa WHERE pa.payment_id = NEW.id;
  END IF;

  IF v_charge_ids IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- Same ascending-id lock order as record_payment to avoid deadlocks.
  PERFORM 1 FROM public.student_charges sc WHERE sc.id = ANY (v_charge_ids) ORDER BY sc.id FOR UPDATE;

  IF EXISTS (
    SELECT 1 FROM public.student_charges sc
    WHERE sc.id = ANY (v_charge_ids)
      AND sc.status <> 'waived'
      AND sc.amount < (
        SELECT COALESCE(sum(pa.amount), 0)
        FROM public.payment_allocations pa
        JOIN public.payments p ON p.id = pa.payment_id
        WHERE pa.student_charge_id = sc.id AND p.status = 'confirmed')
  ) THEN
    RAISE EXCEPTION 'Confirmed payments would exceed the charge amount (overpayment)';
  END IF;

  UPDATE public.student_charges sc
  SET balance = t.amount - t.paid,
      status = CASE WHEN t.amount - t.paid = 0 THEN 'paid' WHEN t.paid > 0 THEN 'partial' ELSE 'pending' END
  FROM (
    SELECT c.id, c.amount,
      COALESCE((SELECT sum(pa.amount)
                FROM public.payment_allocations pa
                JOIN public.payments p ON p.id = pa.payment_id
                WHERE pa.student_charge_id = c.id AND p.status = 'confirmed'), 0) AS paid
    FROM public.student_charges c
    WHERE c.id = ANY (v_charge_ids)
  ) t
  WHERE sc.id = t.id AND sc.status <> 'waived';

  RETURN COALESCE(NEW, OLD);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.enforce_payment_integrity()
RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $fn$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status NOT IN ('pending', 'confirmed') THEN
      RAISE EXCEPTION 'New payments must be pending or confirmed';
    END IF;
    IF NEW.cancelled_by IS NOT NULL OR NEW.cancelled_at IS NOT NULL OR NEW.cancellation_reason IS NOT NULL THEN
      RAISE EXCEPTION 'Cancellation details can only be set when cancelling a payment';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled payments cannot be modified';
  END IF;

  IF NEW.school_id IS DISTINCT FROM OLD.school_id
     OR NEW.student_id IS DISTINCT FROM OLD.student_id
     OR NEW.amount IS DISTINCT FROM OLD.amount THEN
    RAISE EXCEPTION 'Payment school, student and amount cannot be changed';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'pending' AND NEW.status IN ('confirmed', 'cancelled'))
    OR (OLD.status = 'confirmed' AND NEW.status = 'cancelled')) THEN
    RAISE EXCEPTION 'Payment status cannot change from % to %', OLD.status, NEW.status;
  END IF;

  IF NEW.status = 'cancelled' THEN
    IF NEW.cancelled_by IS NULL OR NEW.cancelled_at IS NULL
       OR length(btrim(COALESCE(NEW.cancellation_reason, ''))) < 5 THEN
      RAISE EXCEPTION 'Cancellation requires the cancelling user, time and a reason';
    END IF;
  ELSIF NEW.cancelled_by IS NOT NULL OR NEW.cancelled_at IS NOT NULL OR NEW.cancellation_reason IS NOT NULL THEN
    RAISE EXCEPTION 'Cancellation details can only be set when cancelling a payment';
  END IF;

  IF OLD.status = 'pending' AND NEW.status = 'confirmed' AND EXISTS (
    SELECT 1 FROM public.payment_allocations pa
    JOIN public.student_charges sc ON sc.id = pa.student_charge_id
    WHERE pa.payment_id = NEW.id AND sc.status = 'waived') THEN
    RAISE EXCEPTION 'Cannot confirm a payment allocated to a waived charge';
  END IF;

  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_enforce_payment_integrity ON public.payments;
CREATE TRIGGER trg_enforce_payment_integrity
  BEFORE INSERT OR UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_payment_integrity();

CREATE OR REPLACE FUNCTION public.normalize_new_student_charge()
RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $fn$
BEGIN
  IF NEW.status IS DISTINCT FROM 'waived' THEN
    NEW.balance := NEW.amount;
    NEW.status := 'pending';
  END IF;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_normalize_new_student_charge ON public.student_charges;
CREATE TRIGGER trg_normalize_new_student_charge
  BEFORE INSERT ON public.student_charges
  FOR EACH ROW EXECUTE FUNCTION public.normalize_new_student_charge();

CREATE OR REPLACE FUNCTION public.cancel_payment(p_school_id uuid, p_payment_id uuid, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE
  v_user_id uuid;
  v_reason text;
  v_payment public.payments%ROWTYPE;
  v_receipt_number text;
  v_now timestamptz := now();
  v_charges jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_school_id IS NULL OR NOT public.is_school_admin_or_above(p_school_id) THEN
    RAISE EXCEPTION 'Not a school administrator for this school';
  END IF;

  v_reason := btrim(COALESCE(p_reason, ''));
  IF length(v_reason) < 5 THEN
    RAISE EXCEPTION 'A cancellation reason of at least 5 characters is required';
  END IF;
  IF length(v_reason) > 500 THEN
    RAISE EXCEPTION 'Cancellation reason must be 500 characters or fewer';
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id AND school_id = p_school_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found for this school';
  END IF;
  IF v_payment.status = 'cancelled' THEN
    RAISE EXCEPTION 'Payment is already cancelled';
  END IF;
  IF v_payment.status <> 'confirmed' THEN
    RAISE EXCEPTION 'Only confirmed payments can be cancelled';
  END IF;

  UPDATE public.payments
  SET status = 'cancelled',
      cancelled_by = v_user_id,
      cancelled_at = v_now,
      cancellation_reason = v_reason
  WHERE id = v_payment.id;

  SELECT r.receipt_number INTO v_receipt_number
  FROM public.receipts r WHERE r.payment_id = v_payment.id
  ORDER BY r.created_at LIMIT 1;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'charge_id', sc.id, 'allocated', pa.amount, 'balance', sc.balance, 'status', sc.status)
           ORDER BY sc.id), '[]'::jsonb)
  INTO v_charges
  FROM public.payment_allocations pa
  JOIN public.student_charges sc ON sc.id = pa.student_charge_id
  WHERE pa.payment_id = v_payment.id;

  INSERT INTO public.audit_logs (school_id, user_id, action, entity_type, entity_id, metadata)
  VALUES (p_school_id, v_user_id, 'payment.cancelled', 'payment', v_payment.id,
    jsonb_build_object(
      'reason', v_reason,
      'amount', v_payment.amount,
      'student_id', v_payment.student_id,
      'previous_status', v_payment.status,
      'receipt_number', v_receipt_number,
      'cancelled_at', v_now,
      'charges', v_charges));

  RETURN jsonb_build_object(
    'success', true,
    'payment_id', v_payment.id,
    'status', 'cancelled',
    'cancelled_at', v_now,
    'cancelled_by', v_user_id,
    'cancellation_reason', v_reason,
    'receipt_number', v_receipt_number,
    'charges', v_charges);
END;
$fn$;

REVOKE EXECUTE ON FUNCTION public.cancel_payment(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_payment(uuid, uuid, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_payment_integrity() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.normalize_new_student_charge() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.payments, public.payment_allocations, public.receipts, public.student_charges, public.audit_logs FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.payments, public.payment_allocations, public.receipts FROM authenticated;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.student_charges FROM authenticated;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.audit_logs FROM authenticated;
GRANT SELECT ON public.payments, public.payment_allocations, public.receipts TO authenticated;
GRANT SELECT, INSERT ON public.student_charges, public.audit_logs TO authenticated;