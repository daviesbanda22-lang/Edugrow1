# Project memory

## Product intent & audience

- EduGrow: multi-tenant SaaS for early-learning school management.
- Tenants scoped by `school_id` throughout (auth, queries, RPC params).
- User roles: school admins, teachers, and parents. Admins manage finances/students/links; teachers see own-class students (attendance, assessments, report cards); parents see only their own children (RLS-enforced). Outsiders/signed-out users see nothing.
- Work proceeds in phases with explicit user approval gates; each phase requires a completion report with test evidence and residual limitations before moving on.

## Brand personality & voice

- Production-grade, integrity-first tone; security and data integrity emphasized.
- Reports should be evidence-based: per-role read/write test matrices, verification steps, pre/post data checks, known limitations.

## Visual design & UX direction

- Stack: Vite + React (JSX), Tailwind CSS, Lucide React icons; `@/` alias maps to `src/`.
- Build for production quality, not cookie-cutter — per global `.bolt/prompt` instructions (not restated here).
- Finance UI uses parallel loading states with explicit error messages rather than silent failure.
- Forms validate client-side before RPC submission (no allocations when no outstanding charges, no duplicate charge, allocation ≤ balance, total must equal payment).

## Decisions, constraints & rationale

- Supabase client used directly so RLS applies; no hardcoded school IDs; no bypass of RLS.
- `record_payment` is a SECURITY DEFINER RPC taking `p_allocations jsonb` as a plain array; server validates school/student/charge ownership and allocation totals. Receipts generated in the RPC; audit events `payment.created` / `payment.cancelled`.
- Outstanding charges queried from `student_charges` by `school_id`, `status in ('pending','partial')`, `balance > 0`; relies on stored `balance` column. `StudentCharge` type in `src/types/index.ts` with optional `student` / `fee_structure` (`fee_type`) relations.
- Phase B (approved and applied): RLS infinite-recursion fix on students/parent links via four SQL helpers (`is_teacher_of_student`, `is_parent_of_student`, `is_student_school_admin`, `can_view_student_parent_link`) — all SECURITY DEFINER, owner `postgres`, empty fixed search_path, fully schema-qualified, `STABLE`, EXECUTE granted to `authenticated` only (PUBLIC/anon revoked). Five policies rewritten to use the helpers. Rollback migration prepared (restores original policies, drops helpers).
- Validation pattern established: pre-migration data fingerprints per table, dry-run in rolled-back transaction, then live separate-role tests, post-run fingerprint + leftover-record + RLS-status checks.
- Phase A finance behavior preserved and re-verified (payment, partial charge, cancellation restores balance to pending, audit entry, cross-school refusals).
- Safeguards: no DB schema/RPC changes beyond approved ones, no new tables, no unrelated edits, no `as unknown as` casts.
- Section 7 extra privilege revocations on students/parents/parent links deliberately deferred; user will review hardening separately.
- Known pre-existing TypeScript errors in AdminSchoolsPage, AttendanceHistoryPage, AttendanceMarkingPage, StudentsPage (7 errors) intentionally left unfixed; pre-existing large-bundle build warning accepted.
- Valid parent-link relationship values: mother, father, guardian, other.

## Open questions & assumptions

- Receipt numbers use "max existing + 1" with no lock; concurrent payments could collide unless a unique constraint exists — unverified.
- Parent-link creation checks only the student's school, not the parent's; an admin holding another school's parent ID could potentially link it — untested gap.
- Existing behavior possibly needing review: teachers can't see charges; all school members see all enrolments in their school; teachers see draft report cards for own classes.
- No browser-level end-to-end tests as each role yet (all verification done at DB level) — applies to Record Payment form too.
- Payment cancellation updates `payments` outside the RPC; whether charge balances restore via DB triggers not inspected (though cancellation behavior was verified functionally).