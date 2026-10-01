/*
# Demo Data Seed — Little Stars Early Learning Centre

Seeds fictional demonstration data for the pilot school including:
- 1 school (Little Stars Early Learning Centre, Chipata)
- 1 academic year (2026) with 3 terms
- 4 classes (Baby Class, Middle Class, Reception, Grade 1)
- 4 teachers
- 25 students distributed across classes
- 10 parents linked to students
- Class-teacher assignments
- Fee types and structures
- Sample student charges
- Sample payments and receipts
- Sample attendance records
- Development areas and assessment criteria
- Sample announcements and events
- Subscription plan and school subscription

All data is clearly fictional / demo. No real personal information.
*/

DO $$
DECLARE
  v_school_id uuid;
  v_ay_id uuid;
  v_term1_id uuid;
  v_term2_id uuid;
  v_term3_id uuid;
  v_baby_class_id uuid;
  v_middle_class_id uuid;
  v_reception_id uuid;
  v_grade1_id uuid;
  v_teacher1_id uuid;
  v_teacher2_id uuid;
  v_teacher3_id uuid;
  v_teacher4_id uuid;
  v_student_ids uuid[] := '{}';
  v_sid uuid;
  v_parent_ids uuid[] := '{}';
  v_pid uuid;
  v_ft_tuition uuid;
  v_ft_transport uuid;
  v_ft_meals uuid;
  v_fs_id uuid;
  v_pay_id uuid;
  v_da_lang uuid;
  v_da_num uuid;
  v_da_social uuid;
  v_da_motor uuid;
  v_da_creative uuid;
  v_plan_id uuid;
  i integer;
BEGIN

-- ============================================
-- SCHOOL
-- ============================================
INSERT INTO schools (id, name, slug, school_type, address, province, district, phone, email, status)
VALUES (
  gen_random_uuid(), 'Little Stars Early Learning Centre', 'little-stars',
  'pre_primary', '42 Kapata Road, Chipata', 'Eastern', 'Chipata',
  '+260977123456', 'info@littlestars.demo', 'active'
) RETURNING id INTO v_school_id;

-- ============================================
-- ACADEMIC YEAR & TERMS
-- ============================================
INSERT INTO academic_years (id, school_id, name, start_date, end_date, is_current, status)
VALUES (gen_random_uuid(), v_school_id, '2026', '2026-01-12', '2026-12-04', true, 'active')
RETURNING id INTO v_ay_id;

INSERT INTO terms (id, school_id, academic_year_id, name, start_date, end_date, is_current, status)
VALUES (gen_random_uuid(), v_school_id, v_ay_id, 'Term 1', '2026-01-12', '2026-04-10', false, 'completed')
RETURNING id INTO v_term1_id;

INSERT INTO terms (id, school_id, academic_year_id, name, start_date, end_date, is_current, status)
VALUES (gen_random_uuid(), v_school_id, v_ay_id, 'Term 2', '2026-05-04', '2026-08-07', true, 'active')
RETURNING id INTO v_term2_id;

INSERT INTO terms (id, school_id, academic_year_id, name, start_date, end_date, is_current, status)
VALUES (gen_random_uuid(), v_school_id, v_ay_id, 'Term 3', '2026-09-01', '2026-12-04', false, 'upcoming')
RETURNING id INTO v_term3_id;

-- ============================================
-- CLASSES
-- ============================================
INSERT INTO classes (id, school_id, academic_year_id, name, capacity, status, sort_order)
VALUES (gen_random_uuid(), v_school_id, v_ay_id, 'Baby Class', 20, 'active', 1)
RETURNING id INTO v_baby_class_id;

INSERT INTO classes (id, school_id, academic_year_id, name, capacity, status, sort_order)
VALUES (gen_random_uuid(), v_school_id, v_ay_id, 'Middle Class', 25, 'active', 2)
RETURNING id INTO v_middle_class_id;

INSERT INTO classes (id, school_id, academic_year_id, name, capacity, status, sort_order)
VALUES (gen_random_uuid(), v_school_id, v_ay_id, 'Reception', 25, 'active', 3)
RETURNING id INTO v_reception_id;

INSERT INTO classes (id, school_id, academic_year_id, name, capacity, status, sort_order)
VALUES (gen_random_uuid(), v_school_id, v_ay_id, 'Grade 1', 30, 'active', 4)
RETURNING id INTO v_grade1_id;

-- ============================================
-- TEACHERS (no user accounts yet — linked when they sign up)
-- ============================================
INSERT INTO teachers (id, school_id, first_name, last_name, email, phone, employee_number, qualification, date_joined, status)
VALUES (gen_random_uuid(), v_school_id, 'Grace', 'Mwanza', 'grace.mwanza@littlestars.demo', '+260977200001', 'T-001', 'Diploma in ECE', '2023-01-15', 'active')
RETURNING id INTO v_teacher1_id;

INSERT INTO teachers (id, school_id, first_name, last_name, email, phone, employee_number, qualification, date_joined, status)
VALUES (gen_random_uuid(), v_school_id, 'Joseph', 'Banda', 'joseph.banda@littlestars.demo', '+260977200002', 'T-002', 'Certificate in ECE', '2023-03-01', 'active')
RETURNING id INTO v_teacher2_id;

INSERT INTO teachers (id, school_id, first_name, last_name, email, phone, employee_number, qualification, date_joined, status)
VALUES (gen_random_uuid(), v_school_id, 'Mary', 'Phiri', 'mary.phiri@littlestars.demo', '+260977200003', 'T-003', 'Diploma in Primary Education', '2024-01-10', 'active')
RETURNING id INTO v_teacher3_id;

INSERT INTO teachers (id, school_id, first_name, last_name, email, phone, employee_number, qualification, date_joined, status)
VALUES (gen_random_uuid(), v_school_id, 'David', 'Tembo', 'david.tembo@littlestars.demo', '+260977200004', 'T-004', 'BA Education', '2024-06-15', 'active')
RETURNING id INTO v_teacher4_id;

-- Class-Teacher assignments
INSERT INTO class_teachers (class_id, teacher_id, is_primary) VALUES
  (v_baby_class_id, v_teacher1_id, true),
  (v_middle_class_id, v_teacher2_id, true),
  (v_reception_id, v_teacher3_id, true),
  (v_grade1_id, v_teacher4_id, true);

-- ============================================
-- STUDENTS (25 fictional students)
-- ============================================
WITH new_students AS (
  INSERT INTO students (school_id, admission_number, first_name, middle_name, last_name, date_of_birth, gender, address, admission_date, status) VALUES
    (v_school_id, 'LS-2026-001', 'Chanda', NULL, 'Mulenga', '2021-03-15', 'male', 'Plot 12, Kapata, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-002', 'Bupe', 'Thandiwe', 'Ng''andu', '2021-06-22', 'female', 'House 5, Kalongwezi, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-003', 'Mwila', NULL, 'Sakala', '2021-01-10', 'male', 'Stand 88, Kanjala, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-004', 'Mutale', 'Chisomo', 'Zulu', '2020-11-05', 'female', 'Plot 7, Umodzi, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-005', 'Kelvin', NULL, 'Phiri', '2020-08-18', 'male', 'House 23, Madzimoyo, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-006', 'Chilufya', NULL, 'Banda', '2021-04-02', 'female', 'Stand 44, Hillside, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-007', 'Daliso', 'Mphatso', 'Tembo', '2020-12-14', 'male', 'Plot 3, Town Centre, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-008', 'Natasha', NULL, 'Mwale', '2021-02-28', 'female', 'House 9, Kalongwezi, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-009', 'Kondwani', NULL, 'Lungu', '2020-07-19', 'male', 'Stand 55, Msekera, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-010', 'Wezi', 'Lushomo', 'Simutowe', '2020-09-30', 'female', 'Plot 18, Kapata, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-011', 'Chimwemwe', NULL, 'Daka', '2021-05-11', 'male', 'House 31, Umodzi, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-012', 'Thandiwe', NULL, 'Mumba', '2020-10-08', 'female', 'Stand 66, Hillside, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-013', 'Lusungu', NULL, 'Kamanga', '2021-08-25', 'male', 'Plot 22, Kanjala, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-014', 'Esther', 'Chipego', 'Nyirenda', '2020-06-17', 'female', 'House 14, Madzimoyo, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-015', 'Bwalya', NULL, 'Chisenga', '2021-01-30', 'male', 'Stand 77, Town Centre, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-016', 'Mapalo', NULL, 'Sikazwe', '2020-04-23', 'female', 'Plot 9, Msekera, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-017', 'Tizora', 'Chikondi', 'Mbewe', '2021-07-12', 'male', 'House 40, Kapata, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-018', 'Luyando', NULL, 'Chama', '2020-03-09', 'female', 'Stand 29, Kalongwezi, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-019', 'Mwansa', NULL, 'Kaunda', '2021-09-04', 'male', 'Plot 51, Umodzi, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-020', 'Chibwe', NULL, 'Nkandu', '2020-05-27', 'female', 'House 16, Hillside, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-021', 'Tionge', NULL, 'Moyo', '2021-11-16', 'male', 'Stand 83, Kanjala, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-022', 'Kampamba', 'Mwansa', 'Kasonde', '2020-02-14', 'female', 'Plot 36, Madzimoyo, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-023', 'Chongo', NULL, 'Mutale', '2021-10-03', 'male', 'House 48, Town Centre, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-024', 'Naomi', NULL, 'Sinkala', '2020-01-21', 'female', 'Stand 62, Msekera, Chipata', '2026-01-12', 'active'),
    (v_school_id, 'LS-2026-025', 'Mphatso', NULL, 'Chileka', '2021-12-07', 'male', 'Plot 74, Kapata, Chipata', '2026-01-12', 'active')
  RETURNING id
)
SELECT array_agg(id) INTO v_student_ids FROM new_students;

-- Enroll students into classes (distribute: 6 baby, 7 middle, 6 reception, 6 grade1)
FOR i IN 1..6 LOOP
  INSERT INTO student_enrollments (school_id, student_id, class_id, academic_year_id, term_id, status, enrolled_date)
  VALUES (v_school_id, v_student_ids[i], v_baby_class_id, v_ay_id, v_term2_id, 'active', '2026-01-12');
END LOOP;
FOR i IN 7..13 LOOP
  INSERT INTO student_enrollments (school_id, student_id, class_id, academic_year_id, term_id, status, enrolled_date)
  VALUES (v_school_id, v_student_ids[i], v_middle_class_id, v_ay_id, v_term2_id, 'active', '2026-01-12');
END LOOP;
FOR i IN 14..19 LOOP
  INSERT INTO student_enrollments (school_id, student_id, class_id, academic_year_id, term_id, status, enrolled_date)
  VALUES (v_school_id, v_student_ids[i], v_reception_id, v_ay_id, v_term2_id, 'active', '2026-01-12');
END LOOP;
FOR i IN 20..25 LOOP
  INSERT INTO student_enrollments (school_id, student_id, class_id, academic_year_id, term_id, status, enrolled_date)
  VALUES (v_school_id, v_student_ids[i], v_grade1_id, v_ay_id, v_term2_id, 'active', '2026-01-12');
END LOOP;

-- ============================================
-- PARENTS (10 parents, linked to students)
-- ============================================
WITH new_parents AS (
  INSERT INTO parents (school_id, first_name, last_name, email, phone, address, occupation, status) VALUES
    (v_school_id, 'Martha', 'Mulenga', 'martha.m@demo.zm', '+260977300001', 'Plot 12, Kapata, Chipata', 'Nurse', 'active'),
    (v_school_id, 'Peter', 'Mulenga', 'peter.m@demo.zm', '+260977300002', 'Plot 12, Kapata, Chipata', 'Accountant', 'active'),
    (v_school_id, 'Agnes', 'Sakala', 'agnes.s@demo.zm', '+260977300003', 'Stand 88, Kanjala, Chipata', 'Teacher', 'active'),
    (v_school_id, 'James', 'Zulu', 'james.z@demo.zm', '+260977300004', 'Plot 7, Umodzi, Chipata', 'Driver', 'active'),
    (v_school_id, 'Ruth', 'Phiri', 'ruth.p@demo.zm', '+260977300005', 'House 23, Madzimoyo, Chipata', 'Businesswoman', 'active'),
    (v_school_id, 'Michael', 'Tembo', 'michael.t@demo.zm', '+260977300006', 'Plot 3, Town Centre, Chipata', 'Engineer', 'active'),
    (v_school_id, 'Sarah', 'Mwale', 'sarah.w@demo.zm', '+260977300007', 'House 9, Kalongwezi, Chipata', 'Shop Owner', 'active'),
    (v_school_id, 'Emmanuel', 'Lungu', 'emmanuel.l@demo.zm', '+260977300008', 'Stand 55, Msekera, Chipata', 'Farmer', 'active'),
    (v_school_id, 'Doris', 'Simutowe', 'doris.s@demo.zm', '+260977300009', 'Plot 18, Kapata, Chipata', 'Civil Servant', 'active'),
    (v_school_id, 'Francis', 'Daka', 'francis.d@demo.zm', '+260977300010', 'House 31, Umodzi, Chipata', 'Mechanic', 'active')
  RETURNING id
)
SELECT array_agg(id) INTO v_parent_ids FROM new_parents;

-- Link parents to students
INSERT INTO student_parents (student_id, parent_id, relationship, is_primary_contact) VALUES
  (v_student_ids[1], v_parent_ids[1], 'mother', true),
  (v_student_ids[1], v_parent_ids[2], 'father', false),
  (v_student_ids[2], v_parent_ids[1], 'mother', true),
  (v_student_ids[3], v_parent_ids[3], 'mother', true),
  (v_student_ids[4], v_parent_ids[4], 'father', true),
  (v_student_ids[5], v_parent_ids[5], 'mother', true),
  (v_student_ids[6], v_parent_ids[5], 'mother', true),
  (v_student_ids[7], v_parent_ids[6], 'father', true),
  (v_student_ids[8], v_parent_ids[7], 'mother', true),
  (v_student_ids[9], v_parent_ids[8], 'father', true),
  (v_student_ids[10], v_parent_ids[9], 'mother', true),
  (v_student_ids[11], v_parent_ids[10], 'father', true),
  (v_student_ids[12], v_parent_ids[9], 'mother', true),
  (v_student_ids[13], v_parent_ids[10], 'father', true);

-- ============================================
-- FEE TYPES & STRUCTURES
-- ============================================
INSERT INTO fee_types (id, school_id, name, description) VALUES
  (gen_random_uuid(), v_school_id, 'Tuition', 'Term tuition fees') RETURNING id INTO v_ft_tuition;
INSERT INTO fee_types (id, school_id, name, description) VALUES
  (gen_random_uuid(), v_school_id, 'Transport', 'School transport fee') RETURNING id INTO v_ft_transport;
INSERT INTO fee_types (id, school_id, name, description) VALUES
  (gen_random_uuid(), v_school_id, 'Meals', 'School feeding programme') RETURNING id INTO v_ft_meals;

-- Fee structures for Term 2
INSERT INTO fee_structures (school_id, fee_type_id, academic_year_id, term_id, class_id, amount, due_date) VALUES
  (v_school_id, v_ft_tuition, v_ay_id, v_term2_id, v_baby_class_id, 1500.00, '2026-05-15'),
  (v_school_id, v_ft_tuition, v_ay_id, v_term2_id, v_middle_class_id, 1800.00, '2026-05-15'),
  (v_school_id, v_ft_tuition, v_ay_id, v_term2_id, v_reception_id, 2000.00, '2026-05-15'),
  (v_school_id, v_ft_tuition, v_ay_id, v_term2_id, v_grade1_id, 2200.00, '2026-05-15'),
  (v_school_id, v_ft_transport, v_ay_id, v_term2_id, NULL, 500.00, '2026-05-15'),
  (v_school_id, v_ft_meals, v_ay_id, v_term2_id, NULL, 300.00, '2026-05-15');

-- Sample charges for first 10 students (tuition only for simplicity)
SELECT id INTO v_fs_id FROM fee_structures WHERE school_id = v_school_id AND fee_type_id = v_ft_tuition AND class_id = v_baby_class_id LIMIT 1;
FOR i IN 1..6 LOOP
  INSERT INTO student_charges (school_id, student_id, fee_structure_id, amount, balance, status)
  VALUES (v_school_id, v_student_ids[i], v_fs_id, 1500.00,
    CASE WHEN i <= 3 THEN 0.00 ELSE 1500.00 END,
    CASE WHEN i <= 3 THEN 'paid' ELSE 'pending' END);
END LOOP;

-- Sample payments for first 3 students
FOR i IN 1..3 LOOP
  INSERT INTO payments (id, school_id, student_id, amount, payment_method, payment_date, reference_number, status)
  VALUES (gen_random_uuid(), v_school_id, v_student_ids[i], 1500.00, 'mobile_money', '2026-05-10', 'PAY-2026-' || LPAD(i::text, 4, '0'), 'confirmed')
  RETURNING id INTO v_pay_id;

  INSERT INTO receipts (school_id, payment_id, receipt_number, issued_date)
  VALUES (v_school_id, v_pay_id, 'REC-2026-' || LPAD(i::text, 4, '0'), '2026-05-10');
END LOOP;

-- ============================================
-- ATTENDANCE (sample for a few days)
-- ============================================
-- Baby class attendance for 3 days
FOR i IN 1..6 LOOP
  INSERT INTO attendance_records (school_id, student_id, class_id, term_id, date, status) VALUES
    (v_school_id, v_student_ids[i], v_baby_class_id, v_term2_id, '2026-09-28',
      CASE WHEN random() > 0.15 THEN 'present' ELSE 'absent' END),
    (v_school_id, v_student_ids[i], v_baby_class_id, v_term2_id, '2026-09-29',
      CASE WHEN random() > 0.15 THEN 'present' ELSE 'absent' END),
    (v_school_id, v_student_ids[i], v_baby_class_id, v_term2_id, '2026-09-30',
      CASE WHEN random() > 0.15 THEN 'present' ELSE 'absent' END);
END LOOP;

-- ============================================
-- DEVELOPMENT AREAS & ASSESSMENT CRITERIA
-- ============================================
INSERT INTO development_areas (id, school_id, name, description, sort_order) VALUES
  (gen_random_uuid(), v_school_id, 'Language & Literacy', 'Speaking, listening, pre-reading and pre-writing skills', 1) RETURNING id INTO v_da_lang;
INSERT INTO development_areas (id, school_id, name, description, sort_order) VALUES
  (gen_random_uuid(), v_school_id, 'Numeracy', 'Number recognition, counting, basic mathematical concepts', 2) RETURNING id INTO v_da_num;
INSERT INTO development_areas (id, school_id, name, description, sort_order) VALUES
  (gen_random_uuid(), v_school_id, 'Social & Emotional', 'Interaction, sharing, emotional regulation', 3) RETURNING id INTO v_da_social;
INSERT INTO development_areas (id, school_id, name, description, sort_order) VALUES
  (gen_random_uuid(), v_school_id, 'Motor Skills', 'Fine and gross motor development', 4) RETURNING id INTO v_da_motor;
INSERT INTO development_areas (id, school_id, name, description, sort_order) VALUES
  (gen_random_uuid(), v_school_id, 'Creative Arts', 'Drawing, painting, music and movement', 5) RETURNING id INTO v_da_creative;

INSERT INTO assessment_criteria (school_id, development_area_id, name, sort_order) VALUES
  (v_school_id, v_da_lang, 'Recognises own name in print', 1),
  (v_school_id, v_da_lang, 'Speaks in complete sentences', 2),
  (v_school_id, v_da_lang, 'Follows two-step instructions', 3),
  (v_school_id, v_da_num, 'Counts objects to 10', 1),
  (v_school_id, v_da_num, 'Recognises basic shapes', 2),
  (v_school_id, v_da_num, 'Sorts objects by colour', 3),
  (v_school_id, v_da_social, 'Plays cooperatively with peers', 1),
  (v_school_id, v_da_social, 'Expresses feelings appropriately', 2),
  (v_school_id, v_da_motor, 'Holds pencil correctly', 1),
  (v_school_id, v_da_motor, 'Catches a ball', 2),
  (v_school_id, v_da_creative, 'Draws recognisable shapes', 1),
  (v_school_id, v_da_creative, 'Participates in group singing', 2);

-- ============================================
-- ANNOUNCEMENTS & EVENTS
-- ============================================
INSERT INTO announcements (school_id, title, content, target_audience, priority, is_published, published_at) VALUES
  (v_school_id, 'Welcome to Term 2!', 'We are excited to welcome all learners back for Term 2 of the 2026 academic year. Please ensure your child arrives by 07:30 each morning.', 'all', 'high', true, '2026-05-04 08:00:00+02'),
  (v_school_id, 'Parent-Teacher Conference', 'The Term 1 Parent-Teacher conference will be held on Friday, 22 May 2026. All parents are encouraged to attend to discuss their child''s progress.', 'parents', 'normal', true, '2026-05-10 10:00:00+02'),
  (v_school_id, 'Staff Meeting Reminder', 'All teachers are reminded of the weekly staff meeting every Monday at 14:00 in the staff room.', 'teachers', 'normal', true, '2026-05-05 07:00:00+02'),
  (v_school_id, 'Uniform Reminder', 'Please ensure all children wear their full school uniform daily. Spare uniforms are available from the school office.', 'all', 'low', true, '2026-05-12 09:00:00+02');

INSERT INTO events (school_id, title, description, start_date, end_date, location, event_type, is_all_day) VALUES
  (v_school_id, 'Parent-Teacher Conference', 'Term 1 progress discussion with parents', '2026-05-22 08:00:00+02', '2026-05-22 16:00:00+02', 'School Hall', 'meeting', false),
  (v_school_id, 'Africa Day Celebration', 'Cultural activities and performances celebrating Africa Day', '2026-05-25 09:00:00+02', '2026-05-25 12:00:00+02', 'School Grounds', 'social', false),
  (v_school_id, 'Mid-Term Break', 'Schools closed for mid-term break', '2026-06-15 00:00:00+02', '2026-06-19 23:59:00+02', NULL, 'holiday', true),
  (v_school_id, 'Sports Day', 'Annual inter-class sports competition', '2026-07-10 08:00:00+02', '2026-07-10 15:00:00+02', 'School Grounds', 'social', false),
  (v_school_id, 'End of Term 2', 'Last day of Term 2', '2026-08-07 00:00:00+02', '2026-08-07 23:59:00+02', NULL, 'academic', true);

-- ============================================
-- SUBSCRIPTION PLAN & SCHOOL SUBSCRIPTION
-- ============================================
INSERT INTO subscription_plans (id, name, description, price_monthly, price_yearly, max_students, max_teachers, features, is_active) VALUES
  (gen_random_uuid(), 'Starter', 'For small schools up to 50 students', 200.00, 2000.00, 50, 5,
   '["Student management", "Attendance tracking", "Basic fees", "Parent portal"]', true) RETURNING id INTO v_plan_id;

INSERT INTO subscription_plans (name, description, price_monthly, price_yearly, max_students, max_teachers, features, is_active) VALUES
  ('Growth', 'For growing schools up to 200 students', 500.00, 5000.00, 200, 20,
   '["Everything in Starter", "Assessments", "Report cards", "Advanced analytics", "SMS notifications"]', true),
  ('Enterprise', 'Unlimited students and full features', 1000.00, 10000.00, NULL, NULL,
   '["Everything in Growth", "Multi-branch", "Custom reports", "API access", "Priority support"]', true);

INSERT INTO school_subscriptions (school_id, plan_id, status, start_date, trial_ends_at)
VALUES (v_school_id, v_plan_id, 'trial', '2026-01-12', '2026-02-12 23:59:59+02');

END $$;
