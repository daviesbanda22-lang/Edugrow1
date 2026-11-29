/*
# Finance F4: permanent, atomic receipt numbering

## Summary
Replaces the broken "MAX + 1" receipt-number logic in `record_payment` (it
failed with a PostgreSQL type error, so no payment could be recorded) with a
per-school, per-year counter that is incremented atomically inside the payment
transaction.

## 1. New table: receipt_counters
- `school_id` (uuid, FK -> schools.id, cascade on school delete)
- `year` (integer, 1000-9999, calendar year of the receipt)
- `last_number` (bigint, >= 0, last sequence number issued for that school/year)
- `created_at`, `updated_at` (timestamptz)
- Primary key (school_id, year): exactly one counter per school per year.

## 2. Counter initialisation from existing receipts
- Every existing receipt matching `REC-YYYY-N` (N = 1..18 digits) is parsed.
- One counter per (school, year) is created with last_number = highest N found.
- Receipts that do not match the format are left untouched and each one is
  reported with a WARNING. They can never be duplicated: the function checks
  for an identical existing number before issuing one.
- No existing receipt, payment, allocation or charge row is modified.

## 3. record_payment changes (receipt block only)
- Year = calendar year of the payment date (the same date stored as the
  receipt's issued_date); numbering restarts each year per school.
- Atomic step: INSERT ... ON CONFLICT (school_id, year) DO UPDATE SET
  last_number = last_number + 1 RETURNING last_number. The counter row stays
  locked until the payment transaction ends, so concurrent payments for the
  same school/year are serialised and receive consecutive numbers.
- First use of a school/year with no counter starts after the highest existing
  well-formed number for that school/year.
- If the generated number already exists (manual entry), the counter advances
  until a free number is found.
- Format: REC-YYYY-0001 ... REC-YYYY-9999, REC-YYYY-10000 (never truncated).
- A receipt number is only consumed for confirmed payments.
- Any failure rolls back payment, allocations, receipt AND counter change.
- F1 charge row locking (ordered SELECT ... FOR UPDATE) and all allocation
  validations are unchanged.

## 4. Security
- RLS enabled on receipt_counters with NO policies (deny all).
- All privileges revoked from PUBLIC, anon and authenticated; only
  record_payment (SECURITY DEFINER) manages counters.
- record_payment EXECUTE remains authenticated-only.
- Unique constraint receipts(school_id, receipt_number) is kept.
*/

CREATE TABLE IF NOT EXISTS public.receipt_counters (
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  year integer NOT NULL CHECK (year BETWEEN 1000 AND 9999),
  last_number bigint NOT NULL DEFAULT 0 CHECK (last_number >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (school_id, year)
);

ALTER TABLE public.receipt_counters ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.receipt_counters FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS receipt_counters_updated_at ON public.receipt_counters;
CREATE TRIGGER receipt_counters_updated_at
  BEFORE UPDATE ON public.receipt_counters
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

INSERT INTO public.receipt_counters (school_id, year, last_number)
SELECT r.school_id,
       substring(r.receipt_number from '^REC-([0-9]{4})-')::int,
       max(substring(r.receipt_number from '^REC-[0-9]{4}-([0-9]{1,18})$')::bigint)
FROM public.receipts r
WHERE r.receipt_number ~ '^REC-[1-9][0-9]{3}-[0-9]{1,18}$'
GROUP BY 1, 2
ON CONFLICT (school_id, year)
DO UPDATE SET last_number = GREATEST(public.receipt_counters.last_number, EXCLUDED.last_number);

DO $$
DECLARE
  v_bad RECORD;
  v_count integer := 0;
BEGIN
  FOR v_bad IN
    SELECT id, school_id, receipt_number FROM public.receipts
    WHERE receipt_number !~ '^REC-[1-9][0-9]{3}-[0-9]{1,18}$'
  LOOP
    v_count := v_count + 1;
    RAISE WARNING 'Receipt % (school %) has non-standard number "%"; preserved unchanged and excluded from counter initialisation',
      v_bad.id, v_bad.school_id, v_bad.receipt_number;
  END LOOP;
  RAISE NOTICE 'receipt_counters initialised; % non-standard receipt number(s) found', v_count;
END $$;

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
  v_receipt_year integer;
  v_receipt_seq bigint;
  v_existing_max bigint;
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
    v_receipt_year := extract(year FROM COALESCE(p_payment_date, CURRENT_DATE))::integer;

    -- Seed value used only when this school/year has no counter yet.
    SELECT COALESCE(max(substring(r.receipt_number from '^REC-[0-9]{4}-([0-9]{1,18})$')::bigint), 0)
    INTO v_existing_max
    FROM public.receipts r
    WHERE r.school_id = p_school_id
      AND r.receipt_number ~ ('^REC-' || v_receipt_year::text || '-[0-9]{1,18}$');

    -- Atomic increment; the counter row stays locked until this transaction ends.
    INSERT INTO public.receipt_counters (school_id, year, last_number)
    VALUES (p_school_id, v_receipt_year, v_existing_max + 1)
    ON CONFLICT (school_id, year)
    DO UPDATE SET last_number = public.receipt_counters.last_number + 1
    RETURNING last_number INTO v_receipt_seq;

    LOOP
      v_receipt_number := 'REC-' || v_receipt_year::text || '-' ||
        CASE WHEN v_receipt_seq < 10000 THEN lpad(v_receipt_seq::text, 4, '0') ELSE v_receipt_seq::text END;
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM public.receipts
        WHERE school_id = p_school_id AND receipt_number = v_receipt_number
      );
      UPDATE public.receipt_counters
      SET last_number = last_number + 1
      WHERE school_id = p_school_id AND year = v_receipt_year
      RETURNING last_number INTO v_receipt_seq;
    END LOOP;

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
