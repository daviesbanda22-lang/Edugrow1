# Project memory

## Product intent & audience

- EduGrow: multi-tenant SaaS for early-learning school management.
- Tenants scoped by `school_id` throughout (auth, queries, RPC params).
- User roles include school admins and parents; admins manage finances, parents view their own children (RLS-enforced).

## Brand personality & voice

- Production-grade, integrity-first tone; financial correctness emphasized.
- Detailed phase-based implementation reports expected (modified files, verification steps, residual errors).

## Visual design & UX direction

- Stack: Vite + React (JSX), Tailwind CSS, Lucide React icons; `@/` alias maps to `src/`.
- Build for production quality, not cookie-cutter — per global `.bolt/prompt` instructions (not restated here).
- Finance UI uses parallel loading states with explicit error messages (e.g. "Could not load outstanding charges") rather than silent failure.
- Forms validate client-side before RPC submission (no allocations when no outstanding charges, no duplicate charge, allocation ≤ balance, total must equal payment).

## Decisions, constraints & rationale

- Supabase client used directly so RLS applies; no hardcoded school IDs; no bypass of RLS.
- `record_payment` is a SECURITY DEFINER RPC taking `p_allocations jsonb` as a plain array (not stringified); server validates school/student/charge ownership and allocation totals.
- Outstanding charges queried from `student_charges` filtered by `school_id`, `status in ('pending','partial')`, `balance > 0`; relies on stored `balance` column (same pattern as `StudentChargesPage`).
- `StudentCharge` type lives in `src/types/index.ts` with optional `student` and `fee_structure` (plus `fee_type`) relations.
- Receipts generated inside the RPC; audit log events `payment.created` and `payment.cancelled` preserved.
- Safeguards: no DB schema/RPC changes, no new tables, no unrelated edits, no `as unknown as` casts to hide type errors.
- Known pre-existing TypeScript errors in unrelated pages (AdminSchoolsPage, AttendanceHistoryPage, AttendanceMarkingPage, StudentsPage) are intentionally left unfixed.
- Known build warning about large code bundle is pre-existing and accepted.

## Open questions & assumptions

- Receipt numbers use "max existing + 1" with no lock; concurrent payments could collide unless a unique constraint exists — unverified.
- Payment cancellation updates `payments` row outside the RPC; whether charge balances are restored depends on DB triggers not yet inspected.
- Browser-level end-to-end test of the Record Payment form after the fix has not been performed; only live SQL query verification done.