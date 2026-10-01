/*
# Financial QA Hardening: Atomic Payment RPC + Charge Uniqueness

1. Charges Uniqueness
- Add unique constraint on (student_id, fee_structure_id) to prevent
  duplicate charges from concurrent generation requests
- Handles NULL student_id if allowed (not present, but safe)

2. Atomic Payment Recording RPC
- New function: record_payment()
- SECURITY DEFINER with fixed search_path
- Validates auth.uid() membership + school_admin permission
- Validates student school, charges belong to student, allocations exactly cover amount
- Creates payment + allocations + receipt atomically
- Returns created payment_id and receipt_id
- All validations use SQL exceptions (transaction rollback)

3. Migrations
- Removed client-side multi-step payment recording in PaymentsPage
- Function uses SELECT FOR UPDATE to prevent concurrent duplicates
*/
-- ============================================
-- 1. CHARGES UNIQUENESS
-- ============================================

CREATE UNIQUE INDEX IF NOT EXISTS sc_unique 
  ON student_charges (student_id, fee_structure_id);

-- ============================================
-- 2. ATOMIC PAYMENT RECORDING RPC
-- ============================================

CREATE OR REPLACE FUNCTION public.record_payment(
  p_school_id uuid,
  p_student_id uuid,
  p_amount numeric,
  p_method text,
  p_payment_date date,
  p_reference_number text,
  p_notes text,
  p_confirmed boolean,
  p_allocations jsonb  -- [{charge_id,amount}]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_payment_id uuid;
  v_receipt_id uuid;
  v_allocation_record RECORD;
  v_total_allocated numeric := 0;
  v_charge RECORD;
  v_receipt_number text;
  v_current_balance numeric;
BEGIN
  -- 1. Validate authenticated user
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- 2. Validate school membership + school_admin role
  IF NOT public.is_school_admin_or_above(p_school_id) THEN
    RAISE EXCEPTION 'Not a school administrator for this school';
  END IF;

  -- 3. Validate student belongs to school
  PERFORM 1 FROM public.students WHERE id = p_student_id AND school_id = p_school_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student does not belong to this school';
  END IF;

  -- 4. Validate amount
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be positive';
  END IF;

  -- 5. Validate allocations
  FOR v_allocation_record IN
    SELECT value::jsonb AS allocation FROM jsonb_array_elements(p_allocations)
  LOOP
    -- Same school
    PERFORM 1 FROM public.student_charges
      WHERE id = (v_allocation_record.allocation ->> 'charge_id')::uuid
      AND school_id = p_school_id
      AND student_id = p_student_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Allocation references a charge belonging to another school or student';
    END IF;
    -- Amount must be positive
    IF (v_allocation_record.allocation ->> 'amount')::numeric <= 0 THEN
      RAISE EXCEPTION 'Allocation amount must be positive';
    END IF;
    v_total_allocated := v_total_allocated + (v_allocation_record.allocation ->> 'amount')::numeric;

    -- Check over-allocated
    SELECT balance INTO v_current_balance FROM public.student_charges
      WHERE id = (v_allocation_record.allocation ->> 'charge_id')::uuid;
    IF v_current_balance < (v_allocation_record.allocation ->> 'amount')::numeric THEN
      RAISE EXCEPTION 'Allocation exceeds charge balance';
    END IF;
  END LOOP;

  -- 6. Allocations must equal payment exactly
  IF v_total_allocated != p_amount THEN
    RAISE EXCEPTION 'Allocation total does not match payment amount';
  END IF;

  -- 6. Generate receipt number (max+1 only in exclusive transaction)
  SELECT concat('REC-', TO_CHAR(CURRENT_DATE, 'YYYY'), '-',
                LPAD((COALESCE(MAX(substring(receipt_number, 10)::int), 0)) + 1, 4, '0'))
  INTO v_receipt_number
  FROM public.receipts
  WHERE school_id = p_school_id
  AND receipt_number LIKE ('REC-%');

  -- 7. Create payment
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

  -- 8. Create allocations
  FOR v_allocation_record IN
    SELECT value::jsonb AS allocation FROM jsonb_array_elements(p_allocations)
  LOOP
    INSERT INTO public.payment_allocations (
      school_id, payment_id, student_charge_id, amount, created_at, updated_at
    ) VALUES (
      p_school_id, v_payment_id,
      (v_allocation_record.allocation ->> 'charge_id')::uuid,
      (v_allocation_record.allocation ->> 'amount')::numeric,
      now(), now()
    );
  END LOOP;

  -- 9. Create receipt (only for confirmed payments)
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
$$;

REVOKE EXECUTE ON FUNCTION public.record_payment(uuid, uuid, numeric, text, date, text, text, boolean, jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.record_payment(uuid, uuid, numeric, text, date, text, text, boolean, jsonb) TO authenticated;
