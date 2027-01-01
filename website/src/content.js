/** All words about the product. Every line is checked against the ClinicOS code: do not add a feature here before it is built. */
export const MOMENTS = [
  { time: '9:30', half: 'am', title: 'The desk opens with the day already planned', text: 'See every doctor’s day, week or month. Click a free time to book, drag a visit to move it, and check patients in as they arrive.', points: ['One doctor or room can never be booked twice, even when patients book online at the same moment', 'Reminders go out by WhatsApp and email', 'Patients can book from your clinic website'], image: 'calendar', alt: 'ClinicOS week calendar with visits for two doctors' },
  { time: '10:30', half: 'am', title: 'The doctor opens one page and sees everything', text: 'Medical history, consultations, hair and skin assessments, prescriptions and before and after photos stay on the patient’s page.', points: ['Slide between two photos to compare progress', 'Prescription ready as a PDF', 'A patient photo needs a recorded consent first'], image: 'patient', alt: 'Patient page with next visit, active plans, money due and consent' },
  { time: '11:30', half: 'am', title: 'The patient gets a clear price', text: 'Add packages and single treatments to one list. Discounts and GST are worked out while the patient is sitting with you.', points: ['Drawings that show how a treatment works', 'GST at 0, 5 or 18 percent for each item', 'Take an advance, part or full payment'], image: 'calculator', alt: 'Treatment calculator with a six-session hair package and its total' },
  { time: '4:00', half: 'pm', title: 'The therapist completes session 2 of 6', text: 'Sell a package once and ClinicOS makes every session. Each visit is counted, so nobody has to ask how many are left.', points: ['Sessions done, planned and without a date, on one ring', 'Stock goes down when a session uses an item', 'Therapists can work on only their own sessions'], image: 'plan', alt: 'Hair treatment plan showing two of six sessions done and four left' },
  { time: '8:00', half: 'pm', title: 'You close the day knowing the numbers', text: 'What was billed, what came in, what was spent and who still has to pay. Open any report to see the names behind the number.', points: ['Collection, revenue, outstanding and expense reports', 'Results for each doctor, treatment and package', 'Print any report or save it as a PDF'], image: 'reports', alt: 'Reports page with billed, received, spent and what is left' },
];
export const DESIGNS = [
  ['classic', 'Classic', 'Clean and calm. Suits every clinic.'], ['atlas', 'Atlas', 'A 3D face drawn in map lines. Visitors tap an area to see its treatments.'], ['compass', 'Compass', 'A gold compass whose needle points to each treatment group.'],
  ['layers', 'Layers', 'A block of skin that opens layer by layer as visitors scroll.'], ['silk', 'Silk', 'Green and gold silk moves across the whole screen.'], ['glow', 'Glow', 'Bright and soft. Suits facial and beauty clinics.'], ['noir', 'Noir', 'Black, with a laser line. Suits laser and premium clinics.'],
];
export const ROLES = [
  ['Clinic owner', 'Everything: money, reports, staff, website and settings.'],
  ['Doctor', 'Patients, diagnosis, prescriptions, treatment plans and sessions. No clinic accounts.'],
  ['Receptionist', 'Patients, bookings, follow-ups and website enquiries. No medical notes.'],
  ['Nurse', 'Medical records to read, sessions to complete and stock to check.'],
  ['Therapist', 'Only the sessions assigned to them.'],
  ['Accountant', 'Invoices, payments, refunds, expenses and reports.'],
];
export const STEPS = [
  ['See it in a demo', 'We open a sample clinic and go through a normal day with you.'],
  ['We create your clinic', 'You get your own ClinicOS address and an owner login.'],
  ['Add your details', 'Doctors and their timings, rooms, staff and prices. A starting list of hair and skin treatments is already there.'],
  ['Start booking', 'Your team uses it on a computer or a phone browser. Nothing to install.'],
];
export const PLANS = [
  ['starter', 'Starter', 'For a single-doctor clinic getting organised', ['Patients', 'Appointments and online booking', 'Billing and payments', 'Basic reports']],
  ['growth', 'Growth', 'Everything in Starter, and', ['Hair and skin treatment plans', 'Treatment packages', 'WhatsApp messages', 'Inventory and expenses']],
  ['professional', 'Professional', 'Everything in Growth, and', ['Website builder and blog', 'Advanced reports', 'Many doctors', 'Your own domain name']],
];
export const SAFETY = [
  ['Each clinic is kept apart', 'A login from one clinic does not work on another clinic’s address.'],
  ['Photos are private', 'Patient photos and documents open only through links that stop working after 5 minutes.'],
  ['Changes are written down', 'The activity log shows changes, and who viewed medical records.'],
];
export const QUESTIONS = [
  ['Which clinics is ClinicOS made for?', 'Hair, skin, dermatology, aesthetic and cosmetology clinics, and above all clinics that sell treatments in several sessions, such as PRP, GFC, laser or facials.'],
  ['Do I need to install anything?', 'No. It runs in the browser on a computer, tablet or phone.'],
  ['What do I need for WhatsApp messages?', 'Your own WhatsApp Business API account with approved message templates. You connect it in clinic settings. WhatsApp is part of the Growth plan. Email messages do not need it.'],
  ['Can patients pay online?', 'Yes, with your own Razorpay account connected. Cash, UPI and card payments at the desk can be recorded without it.'],
  ['Can I use my own domain name?', 'Yes, on the Professional plan. Without it, your clinic website has its own address under ClinicOS.'],
  ['Can I take my patient list out?', 'Yes. The clinic owner can export patients, and decides which other staff can.'],
];
