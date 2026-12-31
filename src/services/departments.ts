// One place for every department name in the project.
// Why: users, recruitment forms and event forms write the branch in free text.
// So "CSE", "Computer Science" and "Computer Science and Engineering" all come in.
// This file turns all of them into one short code.

/** The only department values we store. */
export const DEPARTMENTS = [
  'CSE',
  'EE',
  'EEE',
  'ECE',
  'EIE',
  'CE',
  'ME',
  'CHE',
  'MBA',
  'OTHER',
  'UNKNOWN',
] as const;

export type Department = (typeof DEPARTMENTS)[number];

/** Full names for the admin screens. */
export const DEPARTMENT_LABELS: Record<Department, string> = {
  CSE: 'Computer Science and Engineering',
  EE: 'Electrical Engineering',
  EEE: 'Electrical and Electronics Engineering',
  ECE: 'Electronics and Communication Engineering',
  EIE: 'Electronics and Instrumentation Engineering',
  CE: 'Civil Engineering',
  ME: 'Mechanical Engineering',
  CHE: 'Chemical Engineering',
  MBA: 'Management (MBA)',
  OTHER: 'Other department',
  UNKNOWN: 'Not known',
};

// Short codes. We only use them when the whole word matches.
const SHORT_CODES: Record<string, Department> = {
  cse: 'CSE',
  cs: 'CSE',
  ee: 'EE',
  eee: 'EEE',
  ece: 'ECE',
  ec: 'ECE',
  eie: 'EIE',
  ei: 'EIE',
  ce: 'CE',
  me: 'ME',
  mech: 'ME',
  che: 'CHE',
  ch: 'CHE',
  mba: 'MBA',
};

// Long words. The order is the priority. "instrumentation" must come first,
// because "Electronics and Instrumentation" is EIE, not ECE.
const KEYWORDS: Array<{ word: string; department: Department }> = [
  { word: 'instrumentation', department: 'EIE' },
  { word: 'computer', department: 'CSE' },
  { word: 'electronics', department: 'ECE' },
  { word: 'electrical', department: 'EE' },
  { word: 'civil', department: 'CE' },
  { word: 'mechanical', department: 'ME' },
  { word: 'chemical', department: 'CHE' },
  { word: 'management', department: 'MBA' },
  { word: 'business', department: 'MBA' },
];

/** True if the value is one of the 10 codes. */
export function isDepartment(value: string): value is Department {
  return (DEPARTMENTS as readonly string[]).includes(value);
}

/**
 * Turn any department text into one of the 10 codes.
 * Empty text gives UNKNOWN. A text we do not know gives OTHER.
 */
export function normaliseDepartment(value: unknown): Department {
  if (typeof value !== 'string') return 'UNKNOWN';

  // Lowercase, then keep only letters, numbers and single spaces.
  // This removes dots, commas, slashes and extra spaces.
  const text = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  if (text === '') return 'UNKNOWN';
  if (text === 'unknown' || text === 'not known') return 'UNKNOWN';

  // 1. The whole text is a short code, for example "CSE".
  if (SHORT_CODES[text]) return SHORT_CODES[text];

  // "Electrical and Electronics" and "Electrical Electronics" belong to EEE.
  // Check this before "electronics", which would otherwise pick ECE.
  if (/\belectrical\s+(and\s+)?electronics\b/.test(text)) return 'EEE';
  if (/\belectronics\s+(and\s+)?electrical\b/.test(text)) return 'EEE';

  // 2. A long word is inside the text, for example "Computer Science".
  for (const item of KEYWORDS) {
    if (new RegExp(`\\b${item.word}\\b`).test(text)) {
      return item.department;
    }
  }

  // 3. One word of the text is a short code, for example "B.Tech CSE".
  for (const word of text.split(' ')) {
    if (SHORT_CODES[word]) return SHORT_CODES[word];
  }

  // 4. A real answer we cannot map, for example "Mathematics".
  return 'OTHER';
}

/**
 * Read the department from an email domain only.
 * Example: "rahul@cse.nits.ac.in" gives CSE.
 * We never guess from the part before "@".
 */
export function deriveDepartmentFromEmail(email: unknown): Department {
  if (typeof email !== 'string') return 'UNKNOWN';

  const domain = email.split('@')[1]?.toLowerCase().trim();
  if (!domain) return 'UNKNOWN';

  // Only derive a department from NITS college emails. Other domains
  // (gmail, yahoo, etc.) do not encode a department. Match the exact
  // domain or a subdomain, so "notnits.ac.in" is rejected.
  if (domain !== 'nits.ac.in' && !domain.endsWith('.nits.ac.in')) {
    return 'UNKNOWN';
  }

  // Try each part of the domain, from the left: cse.nits.ac.in -> cse.
  for (const part of domain.split('.')) {
    if (SHORT_CODES[part]) return SHORT_CODES[part];

    const keyword = KEYWORDS.find(item => item.word === part);
    if (keyword) return keyword.department;
  }

  return 'UNKNOWN';
}
