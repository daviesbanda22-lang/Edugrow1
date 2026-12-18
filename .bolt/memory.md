# Project memory

## Product intent & audience

- EduGrow: multi-tenant SaaS for early-learning school management.
- Tenants scoped by `school_id` throughout (auth, queries, RPC params).
- User roles: school admins, teachers, and parents. Admins manage finances/students/links; teachers see own-class students (attendance, assessments, report cards, including drafts for assigned classes); parents see only their own children, published report cards only (RLS-enforced). Outsiders/signed-out users see nothing.
- Work proceeds in phases with explicit user approval gates; each phase requires a completion report with test evidence and residual limitations before moving on. Phase B is not yet formally closed — four follow-up items pending approval before Phase C starts.

## Brand personality & voice

- Production-grade, integrity-first tone; security and data integrity emphasized.
- Reports should be evidence-based: per-role read/write test matrices, verification steps, pre/post data checks, known limitations.
- User expects nothing applied without prior approval: no migrations, permission changes, DB modifications, or unrelated code edits without presenting proposals first.

## Visual design & UX direction

- Stack: Vite + React (JSX), Tailwind CSS, Lucide React icons; `@/` alias maps to `src/`.
- Build for production quality, not cookie-cutter — per global `.bolt/prompt` instructions (not restated here).
- Finance UI uses parallel loading states with explicit error messages rather than silent failure.
- Forms validate client-side before RPC submission (no allocations when no outstanding charges, no duplicate charge, allocation ≤ balance, total must equal payment).
- Mobile UX relies on tapping cards to expand/open (school cards in AdminSchoolsPage, student cards on phones in StudentsPage) — currently broken via type errors, see Decisions.
- Assessments and Report Cards screens are placeholders (nothing to browser-test yet).

## Decisions, constraints & rationale

- Supabase client used directly so RLS applies; no hardcoded school IDs; no bypass of RLS.
- `record_payment` is a SECURITY DEFINER RPC taking `p_allocations jsonb` as a plain array; server validates school/student/charge ownership and allocation totals. Receipts generated in the RPC; audit events `payment.created` / `payment.cancelled`.
- Outstanding charges queried from `student_charges` by `school_id`, `status in ('pending','partial')`, `balance > 0`; relies on stored `balance` column. `StudentCharge` type in `src/types/index.ts` with optional `student` / `fee_structure` (`fee_type`) relations.
- Phase B (applied): RLS infinite-recursion fix on students/parent links via four SQL helpers (`is_teacher_of_student`, `is_parent_of_student`, `is_student_school_admin`, `can_view_student_parent_link`) — all SECURITY DEFINER, owner `postgres`, empty fixed search_path, schema-qualified, `STABLE`, EXECUTE granted to `authenticated` only. Five policies rewritten to use the helpers; rollback migration prepared.
- Validation pattern established: pre-migration data fingerprints per table, dry-run in rolled-back transaction, then live separate-role tests, post-run fingerprint + leftover-record + RLS-status checks. All Phase B follow-up tests were run inside rolled-back transactions; nothing was changed.
- Phase A finance behavior preserved and re-verified (payment, partial charge, cancellation restores balance to pending, audit entry, cross-school refusals).
- Safeguards: no DB schema/RPC changes beyond approved ones, no new tables, no unrelated edits, no `as unknown as` casts.
- Section 7 extra privilege revocations on students/parents/parent links deliberately deferred; user will review hardening separately.
- **Cross-school parent-link gap confirmed** (both directions, insert and re-point). Proposed fix awaiting approval: BEFORE INSERT/UPDATE trigger on `student_parents` (`enforce_student_parent_same_school()`, SECURITY DEFINER, empty search_path, EXECUTE revoked from PUBLIC/anon/authenticated); trigger chosen over policy change to cover all writers without touching Phase B policies. Dry-run tests P1–P3/N1–N6 all passed. No existing cross-school rows in production.
- Proposed optional hardening (separate approval): add "parent's school matches row's school" to parent-access rules on report cards, assessments, attendance, charges, payments, allocations, receipts — touches Phase A finance rules so kept separate.
- Report card visibility verified correct per role: admins (own school), teachers (drafts for assigned classes, read-only), parents (published only, linked children), other-school admins (nothing).
- Browser-level testing blocked: no browser, no suitable test accounts (only existing login belongs to no school). Proposed plan awaiting approval: temporary "ZZ" test school + second school with admin/teacher/parent accounts and sample data, manual walkthrough, then cleanup with fingerprint checks.
- The seven TypeScript errors identified (no fixes applied, awaiting approval): AdminSchoolsPage and StudentsPage card-tap broken (real UX bugs); AttendanceMarkingPage lines 585/705 cause white-screen crashes for teachers/admins with no classes or classes with no enrolled students (serious, uncaught); line 716/717 "Mark All Present" button loses styling; lines 585-adjacent and 796 type-mismatches only. All fixes are small and contained.
- Known pre-existing large-bundle build warning accepted.
- Valid parent-link relationship values: mother, father, guardian, other.

## Open questions & assumptions

- Receipt numbers use "max existing + 1" with no lock; concurrent payments could collide unless a unique constraint exists — unverified.
- Parent-access rules on assessments, attendance, charges, payments, allocations, receipts likely share the same missing school check as report cards — assumed exposed, not separately tested.
- Whether teachers seeing drafts for their own classes is intended — user confirmation requested.
- Whether payment cancellation restores charge balances via DB triggers not inspected (cancellation behavior verified functionally).
- Awaiting user approvals: parent-link trigger, optional parent-access hardening, test account creation, and fixes for TS errors 1, 2, 4, 5 (optionally 3, 6, 7). Phase C must not start until these are resolved and Phase B is formally closed.