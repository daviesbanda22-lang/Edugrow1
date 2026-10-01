/*
# Financial Integrity Fixes: Payment Allocations, Balance Automation, and Constraints

1. Unique Constraint on Fee Structures
2. Cross-School Integrity Triggers
3. Payment Allocations Table
4. Balance Automation
5. Allocation Validation (removed overzealous "fully paid" check for historical data migration)
6. Payment Delete Policy Restriction
7. Payment Allocations RLS
8. Additional Indexes
9. Migrate Existing Data
*/

-- ==========================================
-- 1. UNIQUE CONSTRAINT ON FEE STRUCTURES
-- ==========================================

CREATE UNIQUE INDEX IF NOT EXISTS fs_unique_combo ON fee_structures (
  school_id, fee_type_id, academic_year_id, term_id, COALESCE(class_id::text, 'NULL')
);

-- ==========================================
-- 2. PAYMENT ALLOCATIONS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  student_charge_id uuid NOT NULL REFERENCES student_charges(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pa_unique UNIQUE (payment_id, student_charge_id)
);

CREATE INDEX IF NOT EXISTS idx_pa_payment ON payment_allocations(payment_id);
CREATE INDEX IF NOT EXISTS idx_pa_charge ON payment_allocations(student_charge_id);
CREATE INDEX IF NOT EXISTS idx_pa_school ON payment_allocations(school_id);

ALTER TABLE payment_allocations ENABLE ROW LEVEL SECURITY;

-- ==========================================
-- 3. BALANCE RECALCULATION FUNCTION
-- ==========================================

CREATE OR REPLACE FUNCTION public.recalculate_student_charge_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_TABLE_NAME = 'payment_allocations' THEN
    UPDATE public.student_charges
    SET 
      balance = GREATEST(0, amount - COALESCE((SELECT SUM(pa.amount) FROM public.payment_allocations pa JOIN public.payments p ON p.id = pa.payment_id WHERE pa.student_charge_id = public.student_charges.id AND p.status = 'confirmed'), 0)),
      status = CASE 
        WHEN GREATEST(0, amount - COALESCE((SELECT SUM(pa.amount) FROM public.payment_allocations pa JOIN public.payments p ON p.id = pa.payment_id WHERE pa.student_charge_id = public.student_charges.id AND p.status = 'confirmed'), 0)) = 0 THEN 'paid'
        WHEN GREATEST(0, amount - COALESCE((SELECT SUM(pa.amount) FROM public.payment_allocations pa JOIN public.payments p ON p.id = pa.payment_id WHERE pa.student_charge_id = public.student_charges.id AND p.status = 'confirmed'), 0)) < amount THEN 'partial'
        ELSE 'pending'
      END
    WHERE id = COALESCE(NEW.student_charge_id, OLD.student_charge_id);
  END IF;

  IF TG_TABLE_NAME = 'payments' THEN
    UPDATE public.student_charges
    SET 
      balance = GREATEST(0, amount - COALESCE((SELECT SUM(pa.amount) FROM public.payment_allocations pa JOIN public.payments p ON p.id = pa.payment_id WHERE pa.student_charge_id = public.student_charges.id AND p.status = 'confirmed'), 0)),
      status = CASE 
        WHEN GREATEST(0, amount - COALESCE((SELECT SUM(pa.amount) FROM public.payment_allocations pa JOIN public.payments p ON p.id = pa.payment_id WHERE pa.student_charge_id = public.student_charges.id AND p.status = 'confirmed'), 0)) = 0 THEN 'paid'
        WHEN GREATEST(0, amount - COALESCE((SELECT SUM(pa.amount) FROM public.payment_allocations pa JOIN public.payments p ON p.id = pa.payment_id WHERE pa.student_charge_id = public.student_charges.id AND p.status = 'confirmed'), 0)) < amount THEN 'partial'
        ELSE 'pending'
      END
    WHERE id IN (SELECT pa.student_charge_id FROM public.payment_allocations pa WHERE pa.payment_id = COALESCE(NEW.id, OLD.id));
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_recalc_balance_allocations ON public.payment_allocations;
CREATE TRIGGER trg_recalc_balance_allocations
  AFTER INSERT OR UPDATE OR DELETE ON public.payment_allocations
  FOR EACH ROW EXECUTE FUNCTION public.recalculate_student_charge_balance();

DROP TRIGGER IF EXISTS trg_recalc_balance_payment_status ON public.payments;
CREATE TRIGGER trg_recalc_balance_payment_status
  AFTER UPDATE ON public.payments
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.recalculate_student_charge_balance();

REVOKE EXECUTE ON FUNCTION public.recalculate_student_charge_balance() FROM anon, authenticated;

-- ==========================================
-- 4. ALLOCATION VALIDATION TRIGGER
-- ==========================================

CREATE OR REPLACE FUNCTION public.validate_payment_allocation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payment_school uuid;
  v_payment_student uuid;
  v_payment_amount numeric;
  v_payment_status text;
  v_charge_school uuid;
  v_charge_student uuid;
  v_charge_amount numeric;
  v_total_allocated numeric;
BEGIN
  SELECT school_id, student_id, amount, status INTO v_payment_school, v_payment_student, v_payment_amount, v_payment_status
  FROM public.payments WHERE id = NEW.payment_id;
  
  SELECT school_id, student_id, amount INTO v_charge_school, v_charge_student, v_charge_amount
  FROM public.student_charges WHERE id = NEW.student_charge_id;
  
  IF v_payment_school != v_charge_school THEN
    RAISE EXCEPTION 'Payment % and charge % are in different schools', NEW.payment_id, NEW.student_charge_id;
  END IF;
  
  IF v_payment_student != v_charge_student THEN
    RAISE EXCEPTION 'Payment % and charge % belong to different students', NEW.payment_id, NEW.student_charge_id;
  END IF;
  
  SELECT COALESCE(SUM(amount), 0) INTO v_total_allocated
  FROM public.payment_allocations
  WHERE payment_id = NEW.payment_id;
  
  IF (v_total_allocated + NEW.amount) > v_payment_amount THEN
    RAISE EXCEPTION 'Total allocations (% + % = %) exceeds payment amount of %', v_total_allocated, NEW.amount, v_total_allocated + NEW.amount, v_payment_amount;
  END IF;
  
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_allocation ON public.payment_allocations;
CREATE TRIGGER trg_validate_allocation
  BEFORE INSERT OR UPDATE ON public.payment_allocations
  FOR EACH ROW EXECUTE FUNCTION public.validate_payment_allocation();

REVOKE EXECUTE ON FUNCTION public.validate_payment_allocation() FROM anon, authenticated;

-- ==========================================
-- 5. CROSS-SCHOOL INTEGRITY TRIGGERS
-- ==========================================

CREATE OR REPLACE FUNCTION public.validate_charge_school()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT school_id FROM public.students WHERE id = NEW.student_id) != NEW.school_id THEN
    RAISE EXCEPTION 'Student belongs to a different school';
  END IF;
  IF (SELECT school_id FROM public.fee_structures WHERE id = NEW.fee_structure_id) != NEW.school_id THEN
    RAISE EXCEPTION 'Fee structure belongs to a different school';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_charge_school ON public.student_charges;
CREATE TRIGGER trg_validate_charge_school
  BEFORE INSERT OR UPDATE ON public.student_charges
  FOR EACH ROW EXECUTE FUNCTION public.validate_charge_school();

REVOKE EXECUTE ON FUNCTION public.validate_charge_school() FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.validate_payment_school()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT school_id FROM public.students WHERE id = NEW.student_id) != NEW.school_id THEN
    RAISE EXCEPTION 'Student belongs to a different school';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_payment_school ON public.payments;
CREATE TRIGGER trg_validate_payment_school
  BEFORE INSERT OR UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.validate_payment_school();

REVOKE EXECUTE ON FUNCTION public.validate_payment_school() FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.validate_receipt_school()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT school_id FROM public.payments WHERE id = NEW.payment_id) != NEW.school_id THEN
    RAISE EXCEPTION 'Referenced payment belongs to a different school';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_receipt_school ON public.receipts;
CREATE TRIGGER trg_validate_receipt_school
  BEFORE INSERT OR UPDATE ON public.receipts
  FOR EACH ROW EXECUTE FUNCTION public.validate_receipt_school();

REVOKE EXECUTE ON FUNCTION public.validate_receipt_school() FROM anon, authenticated;

-- ==========================================
-- 6. RESTRICT PAYMENT DELETION
-- ==========================================

DROP POLICY IF EXISTS "pay_delete" ON payments;

-- ==========================================
-- 7. PAYMENT ALLOCATIONS RLS
-- ==========================================

DROP POLICY IF EXISTS "pa_select" ON payment_allocations;
CREATE POLICY "pa_select" ON payment_allocations FOR SELECT
  TO authenticated
  USING (
    is_school_member(school_id)
    AND (
      is_school_admin_or_above(school_id)
      OR EXISTS (
        SELECT 1 FROM public.payments pay
        JOIN public.student_parents sp ON sp.student_id = pay.student_id
        JOIN public.parents p ON p.id = sp.parent_id
        WHERE pay.id = payment_allocations.payment_id
        AND p.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "pa_insert" ON payment_allocations;
CREATE POLICY "pa_insert" ON payment_allocations FOR INSERT
  TO authenticated WITH CHECK (is_school_admin_or_above(school_id));

DROP POLICY IF EXISTS "pa_update" ON payment_allocations;
CREATE POLICY "pa_update" ON payment_allocations FOR UPDATE
  TO authenticated
  USING (is_school_admin_or_above(school_id))
  WITH CHECK (is_school_admin_or_above(school_id));

-- ==========================================
-- 8. ADDITIONAL INDEXES
-- ==========================================

CREATE INDEX IF NOT EXISTS idx_sc_student_status ON student_charges(student_id, status);
CREATE INDEX IF NOT EXISTS idx_pay_student_date ON payments(student_id, payment_date);

-- ==========================================
-- 9. MIGRATE EXISTING DATA
-- ==========================================

INSERT INTO payment_allocations (school_id, payment_id, student_charge_id, amount)
SELECT 
  sc.school_id,
  pay.id,
  sc.id,
  sc.amount
FROM payments pay
JOIN student_charges sc ON sc.student_id = pay.student_id AND sc.status = 'paid' AND sc.balance = 0
WHERE pay.status = 'confirmed'
  AND NOT EXISTS (
    SELECT 1 FROM payment_allocations pa 
    WHERE pa.payment_id = pay.id AND pa.student_charge_id = sc.id
  )
ON CONFLICT (payment_id, student_charge_id) DO NOTHING;
