/*
# Finance F1: prevent concurrent payment over-allocation in record_payment

## Summary
The previous version of `record_payment` read each student charge's outstanding
balance without locking the row. Two payments submitted at the same moment could
both read the same balance (e.g. K1,500) and both allocate the full amount,
collecting K3,000 against a K1,500 charge. The balance trigger then clamped the
balance to 0, hiding the overpayment.

This migration replaces the function body (same name, same parameters, same
return value) so that each charge row is locked with `SELECT ... FOR UPDATE`
before its balance is checked.

## 1. Locking behaviour
- Allocations are processed in ascending `charge_id` order, so every payment
  acquires charge locks in the same order. This prevents two payments that
  share several charges from deadlocking each other.
- Each lock is taken with a query that also verifies the charge belongs to the
  given school and student. The balance used for validation is the one returned
  by that locking query, which under READ COMMITTED is the latest committed row
  version (a waiting transaction re-reads the row after the other commits).
- Locks are held until the calling transaction ends. A second payment against
  the same charge waits, then sees the reduced balance and is rejected if it
  would exceed it.

## 2. Validation (all failures raise an exception and roll back everything)
- Authenticated user required (unchanged).
- Caller must be school admin or super admin for the school (unchanged).
- Student must belong to the school (unchanged).
- Payment amount must be positive (unchanged).
- NEW: allocations must be a non-empty JSON array.
- NEW: each allocation needs a charge_id; the same charge may not appear twice.
- Allocation amount must be positive (unchanged).
- Charge must belong to this school and student (unchanged, now under lock).
- NEW: allocations to a waived charge are rejected.
- Allocation may not exceed the locked, current balance (now race-safe).
- Allocation total must equal payment amount (unchanged).

## 3. Unchanged behaviour
- Receipt number generation logic is byte-for-byte the same as before.
- Payment, allocation and receipt inserts are the same; balance triggers still
  recalculate charges. Return value `{payment_id, receipt_id, receipt_number}`
  is unchanged.
- No tables, columns, triggers, RLS policies or other functions are changed.

## 4. Security
- SECURITY DEFINER with empty search_path (unchanged).
- EXECUTE is revoked from PUBLIC and anon and granted to authenticated only
  (anon calls already failed the auth check; this makes it explicit).
*/

CREATE OR REPLACE FUNCTION public.record_payment(
  p_school_id uuid,
  p_student_id uuid,
  p_amount numeric,
  p_method text,
  p_payment_date date,
  p_reference_number text,
  p_notes text,
  p_confirmed boolean,
  p_allocations jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_payment_id uuid;
  v_receipt_id uuid;
  v_alloc RECORD;
  v_charge RECORD;
  v_total_allocated numeric := 0;
  v_alloc_count integer;
  v_distinct_count integer;
  v_receipt_number text;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT public.is_school_admin_or_above(p_school_id) THEN
    RAISE EXCEPTION 'Not a school administrator for this school';
  END IF;

  PERFORM 1 FROM public.students WHERE id = p_student_id AND school_id = p_school_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student does not belong to this school';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be positive';
  END IF;

  IF p_allocations IS NULL OR jsonb_typeof(p_allocations) <> 'array' OR jsonb_array_length(p_allocations) = 0 THEN
    RAISE EXCEPTION 'At least one allocation is required';
  END IF;

  SELECT count(*), count(DISTINCT (e ->> 'charge_id')::uuid)
  INTO v_alloc_count, v_distinct_count
  FROM jsonb_array_elements(p_allocations) AS e;

  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_allocations) AS e WHERE (e ->> 'charge_id') IS NULL) THEN
    RAISE EXCEPTION 'Each allocation must reference a charge';
  END IF;

  IF v_alloc_count <> v_distinct_count THEN
    RAISE EXCEPTION 'A charge can only be allocated once per payment';
  END IF;

  -- Lock charges in ascending id order so concurrent payments never deadlock.
  FOR v_alloc IN
    SELECT (e ->> 'charge_id')::uuid AS charge_id, (e ->> 'amount')::numeric AS amount
    FROM jsonb_array_elements(p_allocations) AS e
    ORDER BY 1
  LOOP
    IF v_alloc.amount IS NULL OR v_alloc.amount <= 0 THEN
      RAISE EXCEPTION 'Allocation amount must be positive';
    END IF;

    SELECT sc.id, sc.balance, sc.status
    INTO v_charge
    FROM public.student_charges AS sc
    WHERE sc.id = v_alloc.charge_id
      AND sc.school_id = p_school_id
      AND sc.student_id = p_student_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Allocation references a charge belonging to another school or student';
    END IF;

    IF v_charge.status = 'waived' THEN
      RAISE EXCEPTION 'Cannot allocate a payment to a waived charge';
    END IF;

    IF v_alloc.amount > v_charge.balance THEN
      RAISE EXCEPTION 'Allocation exceeds charge balance';
    END IF;

    v_total_allocated := v_total_allocated + v_alloc.amount;
  END LOOP;

  IF v_total_allocated <> p_amount THEN
    RAISE EXCEPTION 'Allocation total does not match payment amount';
  END IF;

  SELECT concat('REC-', TO_CHAR(CURRENT_DATE, 'YYYY'), '-',
    LPAD((COALESCE(MAX(substring(receipt_number, 10)::int), 0)) + 1, 4, '0'))
  INTO v_receipt_number
  FROM public.receipts
  WHERE school_id = p_school_id
    AND receipt_number LIKE ('REC-%');

  INSERT INTO public.payments (
    school_id, student_id, amount, payment_method, payment_date,
    reference_number, notes, received_by, status,
    created_at, updated_at
  ) VALUES (
    p_school_id, p_student_id, p_amount, p_method, COALESCE(p_payment_date, CURRENT_DATE),
    p_reference_number, p_notes, v_user_id,
    CASE WHEN p_confirmed = true THEN 'confirmed' ELSE 'pending' END,
    now(), now()
  ) RETURNING id INTO v_payment_id;

  FOR v_alloc IN
    SELECT (e ->> 'charge_id')::uuid AS charge_id, (e ->> 'amount')::numeric AS amount
    FROM jsonb_array_elements(p_allocations) AS e
    ORDER BY 1
  LOOP
    INSERT INTO public.payment_allocations (
      school_id, payment_id, student_charge_id, amount, created_at, updated_at
    ) VALUES (
      p_school_id, v_payment_id, v_alloc.charge_id, v_alloc.amount, now(), now()
    );
  END LOOP;

  IF p_confirmed THEN
    INSERT INTO public.receipts (
      school_id, payment_id, receipt_number, issued_date, issued_by, created_at
    ) VALUES (
      p_school_id, v_payment_id, v_receipt_number, COALESCE(p_payment_date, CURRENT_DATE), v_user_id, now()
    ) RETURNING id INTO v_receipt_id;
  END IF;

  RETURN jsonb_build_object(
    'payment_id', v_payment_id,
    'receipt_id', v_receipt_id,
    'receipt_number', v_receipt_number
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.record_payment(uuid, uuid, numeric, text, date, text, text, boolean, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_payment(uuid, uuid, numeric, text, date, text, text, boolean, jsonb) TO authenticated;
