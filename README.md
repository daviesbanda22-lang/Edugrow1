# EduGrow School Management Platform

A multi-tenant SaaS platform for managing pre-primary, nursery, and early-learning schools in Zambia. Built with a secure, scalable architecture that supports hundreds of independent schools on a shared platform.

## Technology Stack

- **Frontend:** React 18, TypeScript, Vite 5, Tailwind CSS 3
- **Backend:** Supabase (PostgreSQL, Auth, Storage, Edge Functions)
- **Icons:** Lucide React
- **Charts:** Recharts
- **Routing:** React Router DOM v6
- **Date handling:** date-fns
- **Notifications:** react-hot-toast

## Project Structure

```
src/
  components/          Reusable UI components
    ui/                Button, Card, Table, Modal, Badge, Input, etc.
    ProtectedRoute.tsx Route guard with role-based access
  hooks/
    useAuth.tsx         Auth context, session management, role state
  layouts/
    AppLayout.tsx       Main app shell with sidebar navigation
    AuthLayout.tsx      Centered layout for auth pages
  lib/
    supabase.ts         Supabase client singleton
    constants.ts        App-wide constants, role definitions
    audit.ts            Audit logging helper
  pages/
    auth/               Login, SignUp, ForgotPassword
    dashboard/          Role-specific dashboards (Admin, Teacher, Parent, SuperAdmin)
    students/           Student listing, add/edit/delete
    parents/            Parent management
    teachers/           Teacher management
    classes/            Class management
    settings/           Profile and school settings
    admin/              Super admin: schools, subscriptions
    onboarding/         Multi-step school setup wizard
  types/
    index.ts            TypeScript interfaces for all entities
```

## Database Schema

### Core Tables
- **schools** — Tenant table. Each school is an independent tenant.
- **profiles** — User profiles, linked to Supabase auth.users via trigger.
- **school_memberships** — Links users to schools with roles. A user can belong to multiple schools.

### Academic Structure
- **academic_years** — School year periods (e.g., 2026).
- **terms** — Terms within academic years (e.g., Term 1, 2, 3).
- **classes** — School classes/grades (e.g., Baby Class, Reception).
- **teachers** — Teacher records with optional user account link.
- **class_teachers** — Many-to-many assignment of teachers to classes.

### Students & Parents
- **students** — Student records with admission numbers, demographics.
- **parents** — Parent/guardian records with optional user account link.
- **student_parents** — Many-to-many relationship with relationship type.
- **student_enrollments** — Enrolls students into classes per term.

### Finance
- **fee_types** — Categories of fees (tuition, transport, meals).
- **fee_structures** — Fee amounts per class/term.
- **student_charges** — Actual charges applied to students.
- **payments** — Payment records with method and reference.
- **receipts** — Payment receipts with unique numbers.

### Assessments
- **development_areas** — Pre-primary developmental domains.
- **assessment_criteria** — Specific criteria within areas.
- **student_assessments** — Scores per student per criterion.
- **report_cards** — Published report cards per student per term.

### Communication
- **announcements** — School announcements with audience targeting.
- **events** — School calendar events.
- **notifications** — User notifications.

### Platform
- **audit_logs** — Immutable audit trail (insert-only, no update/delete).
- **subscription_plans** — SaaS plans with features and limits.
- **school_subscriptions** — School subscription records.

## Authentication

- **Method:** Supabase email/password authentication.
- **Session:** Managed by Supabase JS client with automatic token refresh.
- **Profile sync:** A database trigger creates a profile row when a new user signs up.
- **Password reset:** Uses Supabase built-in reset flow.
- **Email confirmation:** Disabled for development.

## Role Architecture

| Role | Scope | Access |
|------|-------|--------|
| **SUPER_ADMIN** | Platform-wide | Manage all schools, subscriptions, system activity |
| **SCHOOL_ADMIN** | Per school | Full management of their school's data |
| **TEACHER** | Per school | View assigned classes, record attendance/assessments |
| **PARENT** | Per school | View linked children, attendance, fees, report cards |

- Roles are stored in `school_memberships.role`, NOT in user metadata.
- A user can have different roles at different schools.
- Super admin status is a boolean on the `profiles` table.
- Role checks happen at both the application layer AND the database layer.

## Multi-Tenancy Architecture

Every data table carries a `school_id` column enforced as NOT NULL. Tenant isolation is guaranteed at the database level:

1. **RLS Helper Functions** (SECURITY DEFINER):
   - `is_school_member(school_id)` — checks active membership or super admin
   - `is_school_admin_or_above(school_id)` — checks admin role or super admin
   - `is_super_admin()` — checks platform admin flag
   - `get_user_role_in_school(school_id)` — returns effective role

2. **Policy Pattern:** Every table has 4 policies (SELECT/INSERT/UPDATE/DELETE), each scoped through the helper functions.

3. **Column-Level Grants:** Sensitive columns (role, is_super_admin, school_id) have restricted UPDATE grants to prevent privilege escalation.

## RLS Strategy

### Read Access
- School members can read their school's data via `is_school_member(school_id)`
- Parents are further restricted to only their linked children via JOIN through `student_parents`
- Teachers see classes they're assigned to via JOIN through `class_teachers`
- Super admins can read everything

### Write Access
- Only school admins (or super admins) can create/update/delete most records
- Teachers can insert/update attendance and assessments for their classes
- Parents have no write access to school data
- Audit logs are insert-only — no updates or deletes allowed

### Cross-Tenant Prevention
- No `USING (true)` on any user-data table
- All policies check actual school membership relationships
- Foreign key constraints prevent orphaned records
- Unique constraints prevent duplicate memberships

## Environment Variables

Required in `.env`:
```
VITE_SUPABASE_URL=<your-supabase-url>
VITE_SUPABASE_ANON_KEY=<your-anon-key>
```

These are pre-configured and should not be modified.

## Demo Data

The database is seeded with fictional data for **Little Stars Early Learning Centre** (Chipata, Eastern Province):

- 4 classes: Baby Class, Middle Class, Reception, Grade 1
- 25 students distributed across classes
- 10 parents linked to students
- 4 teachers assigned to classes
- 1 academic year (2026) with 3 terms
- 3 fee types with structures
- Sample charges, payments, and receipts
- 18 attendance records
- 5 development areas with 12 assessment criteria
- 4 announcements and 5 calendar events
- 3 subscription plans

## Security Testing

The following security properties have been verified:

- All 28 tables have Row Level Security enabled
- All 28 tables have 4 RLS policies each (SELECT/INSERT/UPDATE/DELETE)
- All tenant tables have NOT NULL school_id columns
- All school_id columns are indexed
- 40+ foreign key constraints enforce referential integrity
- Audit logs are immutable (UPDATE/DELETE policies return false)
- Column-level UPDATE grants restrict sensitive fields on profiles
- Helper functions use SECURITY DEFINER with explicit search_path

## Phase 2 Features (Planned)

The following modules have placeholder pages with working navigation and will be built next:

- **Attendance recording** — Daily attendance marking interface
- **Fee management** — Fee structure setup, charge generation, payment recording
- **Assessment system** — Teacher assessment entry, score tracking
- **Report cards** — Generation and publication workflow
- **Announcements** — Create, target, and publish announcements
- **Calendar** — Event management and calendar view
- **Reports** — Analytics and data export
- **Notifications** — In-app notification system
- **Storage** — Profile photos, school logos, document uploads
- **SMS/Email** — Notification delivery channels

## Deployment

The application is deployed automatically. The Supabase backend is provisioned and connected. No additional configuration is needed for the foundation to run.
