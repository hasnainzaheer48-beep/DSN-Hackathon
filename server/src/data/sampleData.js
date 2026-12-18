export const SAMPLE_DISCHARGE_SUMMARY = `DISCHARGE SUMMARY (FICTIONAL DEMO RECORD)
Patient: Bilal Hussain | Age: 32 | Admission Date: Day -2 | Discharge Date: Today
Diagnosis: Acute uncomplicated appendicitis, status post laparoscopic appendectomy.

Hospital Course:
Patient underwent an uneventful laparoscopic appendectomy. Post-operatively, pain was well controlled with oral analgesics, bowel function returned, and the patient tolerated a soft diet without vomiting. Incision sites are clean, dry, and intact at discharge.

Discharge Medications:
1. Paracetamol 500 mg — Take 1 tablet every 6 hours as needed for pain (max 4 tablets in 24 hours), after food.
2. Cefuroxime 500 mg — Take 1 tablet twice daily (08:00 and 20:00) for 5 days to prevent infection. Finish the full course.
3. Omeprazole 20 mg — Take 1 capsule once daily before breakfast for 7 days for stomach protection.

Care Instructions:
- Wound care: Keep the laparoscopic incision dressings clean and dry for 48 hours. After 48 hours, you may shower gently and pat dry. Do not soak in a tub or swim for 2 weeks.
- Diet: Start with light, low-fat meals and drink 6-8 glasses of water daily. Avoid spicy or greasy foods for 1 week.
- Activity: Walk gently around the house daily to aid recovery. Avoid lifting anything heavier than 5 kg and avoid strenuous exercise for 2 weeks.

Follow-up:
Surgical outpatient clinic in 7 days with Dr. Ayesha Khan for wound check and stitch assessment.

Warning Signs (Seek urgent care if you notice):
- Fever above 38.0°C (100.4°F) or chills
- Increasing redness, warmth, swelling, or pus/fluid draining from any incision
- Severe or worsening abdominal pain (8/10 or higher)
- Persistent vomiting or inability to keep fluids down`;

export const MOCK_EXTRACTED_PLAN = {
  condition: 'Post-Laparoscopic Appendectomy Recovery',
  summary_plain:
    'You had surgery to remove your appendix and are recovering well. Take your medicines as scheduled, keep your surgery cuts clean and dry, and rest while slowly getting back to light walking.',
  medicines: [
    {
      name: 'Paracetamol',
      dose: '500 mg (1 tablet)',
      times: ['Every 6 hours as needed for pain'],
      instructions: 'Take after food. Do not take more than 4 tablets in 24 hours.',
    },
    {
      name: 'Cefuroxime',
      dose: '500 mg (1 tablet)',
      times: ['08:00', '20:00'],
      instructions: 'Take twice daily for 5 days and finish all tablets.',
    },
    {
      name: 'Omeprazole',
      dose: '20 mg (1 capsule)',
      times: ['Before breakfast'],
      instructions: 'Take once each morning for 7 days to protect your stomach.',
    },
  ],
  care_instructions: [
    {
      category: 'wound_care',
      text: 'Keep dressings clean and dry for 48 hours. After that, shower gently and pat dry. No baths or swimming for 2 weeks.',
    },
    {
      category: 'diet',
      text: 'Eat light, simple meals and drink 6-8 glasses of water a day. Skip spicy or greasy food for 1 week.',
    },
    {
      category: 'activity',
      text: 'Take short walks indoors every day. Do not lift over 5 kg or do heavy exercise for 2 weeks.',
    },
  ],
  follow_up: {
    date_or_timeframe: 'In 7 days',
    with: 'Dr. Ayesha Khan (Surgical outpatient clinic)',
  },
  warning_signs: [
    'Fever over 38.0°C (100.4°F) or chills',
    'Redness, warmth, swelling, or fluid coming from the surgery cuts',
    'Strong belly pain that gets worse instead of better',
    'Throwing up repeatedly or unable to keep water down',
  ],
  unreadable_parts: [],
  checkin_questions: [
    {
      id: 'fever',
      text: 'Do you have a fever (over 38°C) or chills today?',
      type: 'yes_no',
      red_flag_hint: 'Fever after surgery can be an early sign of infection.',
    },
    {
      id: 'wound_redness',
      text: 'Is there any new redness, swelling, or fluid draining from your surgery cuts?',
      type: 'yes_no',
      red_flag_hint: 'Redness or drainage may mean the wound needs checking.',
    },
    {
      id: 'pain_level',
      text: 'How strong is your belly pain today? (1 = very mild, 10 = worst pain)',
      type: 'scale_1_10',
      red_flag_hint: 'High or worsening pain should be reviewed by your care team.',
    },
    {
      id: 'vomiting',
      text: 'Have you vomited or been unable to keep fluids down today?',
      type: 'yes_no',
      red_flag_hint: 'Ongoing vomiting can cause dehydration after surgery.',
    },
  ],
};

export const ALI_PLAN = {
  condition: 'Post-Cardiac Stent (PCI) Recovery',
  summary_plain:
    'You had a small mesh tube (stent) placed to open a heart blood vessel. Take your heart and blood-thinner medicines every single day without skipping, and watch for any chest discomfort or trouble breathing.',
  medicines: [
    {
      name: 'Aspirin',
      dose: '75 mg (1 tablet)',
      times: ['After breakfast'],
      instructions: 'Take once daily. Do not stop taking this without asking your doctor.',
    },
    {
      name: 'Clopidogrel',
      dose: '75 mg (1 tablet)',
      times: ['After breakfast'],
      instructions: 'Take once daily to keep your stent open.',
    },
    {
      name: 'Atorvastatin',
      dose: '40 mg (1 tablet)',
      times: ['21:00'],
      instructions: 'Take once every night before bed.',
    },
  ],
  care_instructions: [
    {
      category: 'activity',
      text: 'Start with slow 10-minute walks on flat ground. Avoid heavy lifting for 1 week.',
    },
    {
      category: 'wound_care',
      text: 'Keep the wrist or groin catheter site clean and dry; avoid rubbing it.',
    },
    {
      category: 'diet',
      text: 'Choose heart-healthy meals low in salt and fried fats.',
    },
  ],
  follow_up: {
    date_or_timeframe: 'In 2 weeks',
    with: 'Cardiology Clinic',
  },
  warning_signs: [
    'Any chest pain, tightness, or pressure',
    'Shortness of breath at rest or with light walking',
    'Swelling, bleeding, or a hard lump at the procedure site',
  ],
  checkin_questions: [
    {
      id: 'chest_pain',
      text: 'Have you felt any chest pain, tightness, or pressure today?',
      type: 'yes_no',
      red_flag_hint: 'Chest pain after a stent needs immediate medical review.',
    },
    {
      id: 'shortness_of_breath',
      text: 'Are you feeling unusually short of breath today?',
      type: 'yes_no',
      red_flag_hint: 'New breathlessness can be an urgent heart warning sign.',
    },
    {
      id: 'pain_level',
      text: 'Rate any discomfort at your procedure site (1 = none, 10 = severe)',
      type: 'scale_1_10',
      red_flag_hint: 'Strong site pain should be checked.',
    },
    {
      id: 'dizziness',
      text: 'Have you felt dizzy or lightheaded today?',
      type: 'yes_no',
      red_flag_hint: 'Dizziness can relate to blood pressure or medicines.',
    },
  ],
};

export const SARA_PLAN = {
  condition: 'Community-Acquired Pneumonia Recovery',
  summary_plain:
    'You were treated in the hospital for a lung infection (pneumonia) and are continuing recovery at home. Finish all your antibiotics, drink plenty of fluids, and tell us right away if breathing gets harder or your fever returns.',
  medicines: [
    {
      name: 'Amoxicillin-Clavulanate',
      dose: '625 mg (1 tablet)',
      times: ['08:00', '20:00'],
      instructions: 'Take with food twice daily until the course is finished.',
    },
    {
      name: 'Paracetamol',
      dose: '500 mg (1 tablet)',
      times: ['As needed every 6 hours'],
      instructions: 'For fever or body aches. Max 4 tablets per day.',
    },
  ],
  care_instructions: [
    {
      category: 'other',
      text: 'Practice gentle deep breathing exercises 3 times a day and rest well.',
    },
    {
      category: 'diet',
      text: 'Drink warm water or clear fluids frequently to help clear mucus.',
    },
    {
      category: 'activity',
      text: 'Rest often and increase light activity slowly as your energy returns.',
    },
  ],
  follow_up: {
    date_or_timeframe: 'In 5 days',
    with: 'Dr. Ayesha Khan (Pulmonary follow-up)',
  },
  warning_signs: [
    'Trouble breathing or fast breathing while resting',
    'High fever over 38.0°C returning',
    'Chest pain when taking a breath',
  ],
  checkin_questions: [
    {
      id: 'shortness_of_breath',
      text: 'Are you having trouble breathing or feeling short of breath?',
      type: 'yes_no',
      red_flag_hint: 'Worsening breathing needs prompt medical attention.',
    },
    {
      id: 'fever',
      text: 'Do you have a fever or chills today?',
      type: 'yes_no',
      red_flag_hint: 'Returning fever may mean the infection is not settling.',
    },
    {
      id: 'pain_level',
      text: 'Rate any chest or body pain today (1 = minimal, 10 = severe)',
      type: 'scale_1_10',
      red_flag_hint: 'Helps track recovery and comfort.',
    },
    {
      id: 'cough_worsening',
      text: 'Is your cough getting worse compared to yesterday?',
      type: 'yes_no',
      red_flag_hint: 'Tracks whether lung symptoms are improving.',
    },
  ],
};

export const MOCK_IMAGE_EXTRACTED_PLAN = {
  condition: 'Post-Discharge Prescription & Wound Care',
  summary_plain:
    'Your doctor prescribed antibiotics and a stomach-protecting medicine after your procedure. Please verify any unclear handwritten doses with your care team before starting.',
  medicines: [
    {
      name: 'Amoxicillin-Clavulanate',
      dose: '625 mg',
      times: ['08:00', '20:00'],
      instructions: 'Take after meals for 5 days.',
      confidence: 'high',
      note: '',
    },
    {
      name: 'Paracetamol (unclear strength)',
      dose: '',
      times: [],
      instructions: 'Handwriting for strength and frequency is smudged; verify before approving.',
      confidence: 'low',
      note: 'Handwritten dosage (looks like 500 mg or 650 mg) and timing could not be read clearly.',
    },
    {
      name: 'Omeprazole',
      dose: '20 mg',
      times: ['Before breakfast'],
      instructions: 'Take once daily before your morning meal.',
      confidence: 'high',
      note: '',
    },
  ],
  care_instructions: [
    {
      category: 'wound_care',
      text: 'Keep the dressing clean and dry for 48 hours.',
    },
    {
      category: 'activity',
      text: 'Rest today and avoid heavy lifting for 1 week.',
    },
  ],
  follow_up: {
    date_or_timeframe: 'In 7 days',
    with: 'Outpatient Clinic',
  },
  warning_signs: [
    'Fever over 38.0°C or chills',
    'New redness, swelling, or drainage around the wound',
    'Severe pain or trouble breathing',
  ],
  unreadable_parts: [
    'Paracetamol dosage strength and frequency line (smudged handwriting)',
    'Bottom-right prescriber stamp date',
  ],
  checkin_questions: [
    {
      id: 'fever',
      text: 'Do you have a fever or chills today?',
      type: 'yes_no',
      red_flag_hint: 'Fever can signal an infection.',
    },
    {
      id: 'wound_redness',
      text: 'Is there any new redness, swelling, or fluid at your wound?',
      type: 'yes_no',
      red_flag_hint: 'Wound redness or drainage should be checked promptly.',
    },
    {
      id: 'pain_level',
      text: 'How strong is your pain today? (1 = very mild, 10 = worst pain)',
      type: 'scale_1_10',
      red_flag_hint: 'Helps track recovery and detect worsening pain.',
    },
    {
      id: 'vomiting',
      text: 'Have you had vomiting or trouble keeping fluids down?',
      type: 'yes_no',
      red_flag_hint: 'Persistent vomiting can lead to dehydration.',
    },
  ],
};
