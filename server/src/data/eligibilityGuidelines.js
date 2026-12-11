/**
 * @file eligibilityGuidelines.js
 * @description Official Indian blood-donor eligibility guidelines (NBTC / CDSCO / MoHFW).
 * Every chunk includes an official source URL and avoids invented medical rules.
 */

const ELIGIBILITY_GUIDELINES = [
  {
    chunkId: 'nbtc-age-and-weight',
    title: 'Age and Weight Requirements',
    sourceName: 'NBTC (National Blood Transfusion Council)',
    sourceUrl: 'https://nbtc.naco.gov.in/',
    text:
      'Under NBTC guidelines in India, whole-blood donors must be between 18 and 65 years of age (first-time donors are generally accepted up to 60 years of age). Minimum body weight is 45 kg for a standard 350 ml blood collection bag and 55 kg for a 450 ml blood collection bag.',
  },
  {
    chunkId: 'nbtc-hemoglobin-and-vitals',
    title: 'Hemoglobin and Vital Signs',
    sourceName: 'NBTC (National Blood Transfusion Council)',
    sourceUrl: 'https://nbtc.naco.gov.in/',
    text:
      'Donors must have a minimum hemoglobin (Hb) level of 12.5 g/dL (applicable to both male and female whole-blood donors). Vital signs must be within normal limits: regular pulse between 60 and 100 beats per minute, systolic blood pressure 100 to 140 mmHg, diastolic blood pressure 60 to 90 mmHg, and normal body temperature (afebrile). Donors must be in good general health and have eaten a meal prior to donation.',
  },
  {
    chunkId: 'nbtc-donation-intervals',
    title: 'Minimum Interval Between Donations',
    sourceName: 'NBTC (National Blood Transfusion Council)',
    sourceUrl: 'https://nbtc.naco.gov.in/',
    text:
      'The minimum mandatory gap between whole-blood donations is 90 days (3 months) for male donors and 120 days (4 months) for female donors. For apheresis (plateletpheresis or plasmapheresis), at least 48 hours must elapse between procedures, subject to platelet count checks and annual limits.',
  },
  {
    chunkId: 'cdsco-temporary-deferral-procedures',
    title: 'Temporary Deferrals: Tattoos, Piercings, Alcohol, and Transfusions',
    sourceName: 'CDSCO (Drugs and Cosmetics Rules, Schedule F Part XII-B)',
    sourceUrl: 'https://cdsco.gov.in/',
    text:
      'Donors are temporarily deferred for 12 months after receiving a tattoo, body piercing, acupuncture, or a blood transfusion or organ transplant. Alcohol consumption requires waiting at least 24 hours before donating. Major surgery requires deferral until complete recovery and clearance by the medical officer.',
  },
  {
    chunkId: 'nbtc-temporary-deferral-illness-vaccines-pregnancy',
    title: 'Temporary Deferrals: Illness, Medications, Vaccines, and Pregnancy',
    sourceName: 'NBTC / MoHFW e-RaktKosh Guidelines',
    sourceUrl: 'https://eraktkosh.mohfw.gov.in/',
    text:
      'Active infections, fever, cold, flu, or ongoing antibiotic courses require deferral until full recovery and completion of medication. Live attenuated vaccines (such as MMR, BCG, or Oral Polio) require a 2 to 4 week deferral, while inactivated/toxoid vaccines (such as Tetanus, Hepatitis B, or inactivated COVID-19) require waiting until local or systemic symptoms resolve (typically 24 to 48 hours). Women are deferred during pregnancy and for 12 months post-delivery or until cessation of breastfeeding.',
  },
  {
    chunkId: 'cdsco-permanent-deferrals',
    title: 'Permanent Deferrals and Medical Officer Screening',
    sourceName: 'CDSCO (Drugs and Cosmetics Rules, Schedule F Part XII-B)',
    sourceUrl: 'https://cdsco.gov.in/',
    text:
      'Permanent deferral applies to individuals with HIV/AIDS, Hepatitis B (HBsAg), Hepatitis C (HCV), Syphilis, malignancy or cancer, severe cardiovascular or chronic kidney/liver disease, bleeding disorders such as hemophilia, insulin-dependent diabetes, epilepsy requiring continuous medication, or a history of intravenous drug abuse. Final donor eligibility always rests with the licensed blood center Medical Officer.',
  },
];

module.exports = { ELIGIBILITY_GUIDELINES };
