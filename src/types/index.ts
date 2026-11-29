export interface School {
  id: string;
  name: string;
  slug: string;
  school_type: string;
  address: string | null;
  province: string | null;
  district: string | null;
  phone: string | null;
  email: string | null;
  logo_url: string | null;
  website: string | null;
  description: string | null;
  status: string;
  settings: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  is_super_admin: boolean;
  created_at: string;
  updated_at: string;
}

export interface SchoolMembership {
  id: string;
  school_id: string;
  user_id: string;
  role: 'school_admin' | 'teacher' | 'parent';
  status: string;
  created_at: string;
  updated_at: string;
  school?: School;
  profile?: Profile;
}

export interface AcademicYear {
  id: string;
  school_id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  status: string;
  created_at: string;
}

export interface Term {
  id: string;
  school_id: string;
  academic_year_id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  status: string;
  created_at: string;
}

export interface SchoolClass {
  id: string;
  school_id: string;
  academic_year_id: string;
  name: string;
  description: string | null;
  capacity: number;
  status: string;
  sort_order: number;
  created_at: string;
}

export interface Teacher {
  id: string;
  school_id: string;
  user_id: string | null;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  email: string | null;
  phone: string | null;
  employee_number: string | null;
  qualification: string | null;
  date_joined: string | null;
  avatar_url: string | null;
  notes: string | null;
  status: string;
  created_at: string;
}

export interface Student {
  id: string;
  school_id: string;
  admission_number: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  date_of_birth: string | null;
  gender: string | null;
  address: string | null;
  avatar_url: string | null;
  admission_date: string | null;
  status: string;
  medical_notes: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Parent {
  id: string;
  school_id: string;
  user_id: string | null;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  occupation: string | null;
  status: string;
  created_at: string;
}

export interface StudentParent {
  id: string;
  student_id: string;
  parent_id: string;
  relationship: string;
  is_primary_contact: boolean;
  student?: Student;
  parent?: Parent;
}

export interface ClassTeacher {
  id: string;
  class_id: string;
  teacher_id: string;
  is_primary: boolean;
  created_at: string;
  teacher?: Teacher;
  class?: SchoolClass;
}

export interface StudentEnrollment {
  id: string;
  school_id: string;
  student_id: string;
  class_id: string;
  academic_year_id: string;
  term_id: string;
  status: string;
  enrolled_date: string | null;
  student?: Student;
  class?: SchoolClass;
}

export interface AttendanceRecord {
  id: string;
  school_id: string;
  student_id: string;
  class_id: string;
  term_id: string;
  date: string;
  status: string;
  notes: string | null;
  recorded_by: string | null;
  student?: Student;
}

export interface FeeType {
  id: string;
  school_id: string;
  name: string;
  description: string | null;
  status: string;
}

export interface FeeStructure {
  id: string;
  school_id: string;
  fee_type_id: string;
  academic_year_id: string;
  term_id: string;
  class_id: string | null;
  amount: number;
  due_date: string | null;
  fee_type?: FeeType;
}

export interface StudentCharge {
  id: string;
  school_id: string;
  student_id: string;
  fee_structure_id: string;
  amount: number;
  balance: number;
  status: string;
  student?: Student;
  fee_structure?: FeeStructure;
}

export interface Payment {
  id: string;
  school_id: string;
  student_id: string;
  amount: number;
  payment_method: string;
  payment_date: string;
  reference_number: string | null;
  notes: string | null;
  received_by: string | null;
  status: string;
  cancelled_by?: string | null;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
  student?: Student;
  canceller?: Pick<Profile, 'first_name' | 'last_name' | 'email'> | null;
}

export interface PaymentAllocation {
  id: string;
  school_id: string;
  payment_id: string;
  student_charge_id: string;
  amount: number;
  created_at: string;
  updated_at: string;
}

export interface Receipt {
  id: string;
  school_id: string;
  payment_id: string;
  receipt_number: string;
  issued_date: string;
  issued_by: string | null;
  payment?: Payment;
}

export interface Announcement {
  id: string;
  school_id: string;
  title: string;
  content: string;
  target_audience: string;
  priority: string;
  is_published: boolean;
  published_at: string | null;
  created_by: string | null;
  created_at: string;
}

export interface SchoolEvent {
  id: string;
  school_id: string;
  title: string;
  description: string | null;
  start_date: string;
  end_date: string | null;
  location: string | null;
  event_type: string;
  is_all_day: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  school_id: string | null;
  user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  description: string | null;
  price_monthly: number;
  price_yearly: number;
  max_students: number | null;
  max_teachers: number | null;
  features: string[];
  is_active: boolean;
}

export interface SchoolSubscription {
  id: string;
  school_id: string;
  plan_id: string;
  status: string;
  start_date: string;
  end_date: string | null;
  trial_ends_at: string | null;
  plan?: SubscriptionPlan;
  school?: School;
}
