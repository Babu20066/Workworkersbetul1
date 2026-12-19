// Strict Indian mobile, Email, Full Name, and UIDAI Aadhaar (Verhoeff) validators

const VERHOEFF_D: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export function verifyVerhoeffChecksum(numStr: string): boolean {
  if (!/^\d+$/.test(numStr)) return false;
  let c = 0;
  for (let i = 0; i < numStr.length; i += 1) {
    const digit = Number(numStr.charAt(numStr.length - 1 - i));
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digit]];
  }
  return c === 0;
}

export function normalizeIndianPhoneDigits(raw: string): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits.slice(0, 10);
}

export function validateIndianPhone(raw: string): {
  valid: boolean;
  digits10: string;
  formatted: string;
  error?: string;
} {
  const digits = normalizeIndianPhoneDigits(raw);
  if (!digits) {
    return {
      valid: false,
      digits10: '',
      formatted: '',
      error: 'Enter a 10-digit Indian mobile number.',
    };
  }
  if (digits.length !== 10) {
    return {
      valid: false,
      digits10: digits,
      formatted: `+91 ${digits}`,
      error: `Indian mobile number must be exactly 10 digits (${digits.length}/10 entered).`,
    };
  }
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      valid: false,
      digits10: digits,
      formatted: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
      error: 'Indian mobile number must start with 6, 7, 8, or 9.',
    };
  }
  if (/^(\d)\1{9}$/.test(digits)) {
    return {
      valid: false,
      digits10: digits,
      formatted: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
      error: 'Please enter a genuine mobile number (repeated digits are not allowed).',
    };
  }
  return {
    valid: true,
    digits10: digits,
    formatted: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
  };
}

const COMMON_EMAIL_DOMAIN_TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmil.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmal.com': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahoo.co': 'yahoo.com',
  'outlok.com': 'outlook.com',
  'hotmial.com': 'hotmail.com',
};

export function validateEmailAddress(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
  suggestion?: string;
} {
  const normalized = String(raw || '').trim().toLowerCase();
  if (!normalized) {
    return { valid: false, normalized: '', error: 'Email address is required.' };
  }
  if (normalized.length > 120 || /\s/.test(normalized)) {
    return { valid: false, normalized, error: 'Email cannot contain spaces or exceed 120 characters.' };
  }
  const emailRegex = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z]{2,12})+$/;
  if (!emailRegex.test(normalized) || normalized.includes('..')) {
    return {
      valid: false,
      normalized,
      error: 'Enter a valid email address (e.g., name@gmail.com).',
    };
  }
  const [localPart, domain] = normalized.split('@');
  const suggestedDomain = COMMON_EMAIL_DOMAIN_TYPOS[domain];
  if (suggestedDomain) {
    return {
      valid: false,
      normalized,
      suggestion: `${localPart}@${suggestedDomain}`,
      error: `Did you mean ${localPart}@${suggestedDomain}?`,
    };
  }
  return { valid: true, normalized };
}

export function validateFullName(raw: string): {
  valid: boolean;
  cleaned: string;
  error?: string;
} {
  const cleaned = String(raw || '').trim().replace(/\s+/g, ' ');
  if (cleaned.length < 2) {
    return { valid: false, cleaned, error: 'Enter your full name (minimum 2 characters).' };
  }
  if (cleaned.length > 80) {
    return { valid: false, cleaned, error: 'Name must be 80 characters or fewer.' };
  }
  if (!/^[a-zA-Z\u0900-\u097F.'\-\s]+$/.test(cleaned)) {
    return { valid: false, cleaned, error: 'Name should contain letters only (no numbers or symbols).' };
  }
  return { valid: true, cleaned };
}

export function formatAadhaarInput(raw: string): string {
  const digits = String(raw || '').replace(/\D+/g, '').slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function maskAadhaarNumber(raw: string): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (digits.length < 4) return 'XXXX-XXXX-XXXX';
  return `XXXX-XXXX-${digits.slice(-4)}`;
}

export function validateAadhaarNumber(raw: string): {
  valid: boolean;
  digits12: string;
  formatted: string;
  masked: string;
  lastFour: string;
  error?: string;
} {
  const digits = String(raw || '').replace(/\D+/g, '').slice(0, 12);
  const formatted = formatAadhaarInput(digits);
  const lastFour = digits.slice(-4);
  const masked = maskAadhaarNumber(digits);

  if (!digits) {
    return {
      valid: false,
      digits12: '',
      formatted: '',
      masked: 'XXXX-XXXX-XXXX',
      lastFour: '',
      error: 'Enter your 12-digit Aadhaar number.',
    };
  }
  if (digits.length !== 12) {
    return {
      valid: false,
      digits12: digits,
      formatted,
      masked,
      lastFour,
      error: `Aadhaar number must be exactly 12 digits (${digits.length}/12 entered).`,
    };
  }
  if (!/^[2-9]\d{11}$/.test(digits)) {
    return {
      valid: false,
      digits12: digits,
      formatted,
      masked,
      lastFour,
      error: 'Valid Aadhaar numbers cannot start with 0 or 1.',
    };
  }
  if (/^(\d)\1{11}$/.test(digits)) {
    return {
      valid: false,
      digits12: digits,
      formatted,
      masked,
      lastFour,
      error: 'Please enter a valid Aadhaar number.',
    };
  }
  if (!verifyVerhoeffChecksum(digits)) {
    return {
      valid: false,
      digits12: digits,
      formatted,
      masked,
      lastFour,
      error: 'Invalid Aadhaar checksum. Please double-check all 12 digits.',
    };
  }
  return {
    valid: true,
    digits12: digits,
    formatted,
    masked,
    lastFour,
  };
}
