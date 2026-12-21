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

export type ValidatableKycDocType =
  | 'aadhaar'
  | 'pan'
  | 'voter_id'
  | 'driving_license'
  | 'passport'
  | 'gst'
  | 'trade_license'
  | 'udyam'
  | 'bank_passbook'
  | 'other';

export interface KycDocInputMeta {
  maxLength: number;
  targetLengthLabel: string;
  inputMode: 'numeric' | 'text';
  placeholder: string;
  helperHint: string;
}

export interface KycDocValidationResult {
  valid: boolean;
  normalized: string;
  formatted: string;
  masked: string;
  lastFour: string;
  enteredLength: number;
  targetLength?: number;
  error?: string;
}

export function getKycDocumentInputMeta(docType: ValidatableKycDocType): KycDocInputMeta {
  switch (docType) {
    case 'aadhaar':
      return {
        maxLength: 14,
        targetLengthLabel: '12 digits',
        inputMode: 'numeric',
        placeholder: '1234 5678 9012',
        helperHint: '12 digits (starts 2–9, checksum verified)',
      };
    case 'pan':
      return {
        maxLength: 10,
        targetLengthLabel: '10 chars',
        inputMode: 'text',
        placeholder: 'ABCDE1234F',
        helperHint: '5 letters + 4 digits + 1 letter',
      };
    case 'voter_id':
      return {
        maxLength: 10,
        targetLengthLabel: '10 chars',
        inputMode: 'text',
        placeholder: 'ABC1234567',
        helperHint: '3 letters + 7 digits (EPIC)',
      };
    case 'driving_license':
      return {
        maxLength: 17,
        targetLengthLabel: '15–16 chars',
        inputMode: 'text',
        placeholder: 'MP09 20200012345',
        helperHint: '2-letter state + 2-digit RTO + 11–12 digits',
      };
    case 'gst':
      return {
        maxLength: 15,
        targetLengthLabel: '15 chars',
        inputMode: 'text',
        placeholder: '23ABCDE1234F1Z5',
        helperHint: '2-digit state (01–38) + PAN + entity + Z + check',
      };
    case 'udyam':
      return {
        maxLength: 19,
        targetLengthLabel: '16 chars',
        inputMode: 'text',
        placeholder: 'UDYAM-MP-00-0012345',
        helperHint: 'Format: UDYAM-XX-00-0000000',
      };
    case 'passport':
      return {
        maxLength: 8,
        targetLengthLabel: '8 chars',
        inputMode: 'text',
        placeholder: 'M4829102',
        helperHint: '1 letter + 7 digits',
      };
    case 'trade_license':
      return {
        maxLength: 20,
        targetLengthLabel: '5–20 chars',
        inputMode: 'text',
        placeholder: 'TL-4829',
        helperHint: 'Letters/digits (min 5 chars, at least 2 digits)',
      };
    case 'bank_passbook':
      return {
        maxLength: 18,
        targetLengthLabel: '9–18 digits / IFSC',
        inputMode: 'text',
        placeholder: 'Account No. or SBIN0001234',
        helperHint: '9–18 digit A/C number OR 11-char IFSC code',
      };
    case 'other':
    default:
      return {
        maxLength: 24,
        targetLengthLabel: '4–24 chars',
        inputMode: 'text',
        placeholder: 'RC-982341 / Ref No.',
        helperHint: '4–24 letters/digits (no repeated junk)',
      };
  }
}

export function formatKycDocumentInput(docType: ValidatableKycDocType, raw: string): string {
  const input = String(raw || '');
  switch (docType) {
    case 'aadhaar':
      return formatAadhaarInput(input);
    case 'pan':
    case 'voter_id':
      return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    case 'gst':
      return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
    case 'passport':
      return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    case 'driving_license': {
      const clean = input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
      if (clean.length <= 4) return clean;
      return `${clean.slice(0, 4)} ${clean.slice(4)}`;
    }
    case 'udyam': {
      let clean = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
      // Allow users to type either the full "UDYAMMP..." or just "MP00..."
      if (clean.length > 0 && !'UDYAM'.startsWith(clean) && !clean.startsWith('UDYAM')) {
        clean = `UDYAM${clean}`;
      }
      clean = clean.slice(0, 16);
      const p1 = clean.slice(0, 5);
      const p2 = clean.slice(5, 7);
      const p3 = clean.slice(7, 9);
      const p4 = clean.slice(9, 16);
      return [p1, p2, p3, p4].filter(Boolean).join('-');
    }
    case 'trade_license':
      return input.toUpperCase().replace(/[^A-Z0-9/-]/g, '').slice(0, 20);
    case 'bank_passbook':
      return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 18);
    case 'other':
    default:
      return input.toUpperCase().replace(/[^A-Z0-9/\- ]/g, '').replace(/\s+/g, ' ').slice(0, 24);
  }
}

export function maskKycDocumentNumber(docType: ValidatableKycDocType, raw: string): string {
  if (docType === 'aadhaar') return maskAadhaarNumber(raw);
  const clean = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (clean.length <= 4) return clean || '••••';
  return `${'•'.repeat(Math.min(8, clean.length - 4))}${clean.slice(-4)}`;
}

export function validateKycDocumentNumber(
  docType: ValidatableKycDocType,
  raw: string
): KycDocValidationResult {
  if (docType === 'aadhaar') {
    const res = validateAadhaarNumber(raw);
    return {
      valid: res.valid,
      normalized: res.digits12,
      formatted: res.formatted,
      masked: res.masked,
      lastFour: res.lastFour,
      enteredLength: res.digits12.length,
      targetLength: 12,
      error: res.error,
    };
  }

  const formatted = formatKycDocumentInput(docType, raw);
  const compact = formatted.replace(/[\s\-/]/g, '').toUpperCase();
  const lastFour = compact.slice(-4);
  const masked = maskKycDocumentNumber(docType, compact);

  switch (docType) {
    case 'pan': {
      if (!compact) {
        return { valid: false, normalized: '', formatted: '', masked: '', lastFour: '', enteredLength: 0, targetLength: 10, error: 'Enter your 10-character PAN number.' };
      }
      if (compact.length !== 10) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, targetLength: 10, error: `PAN must be exactly 10 characters (${compact.length}/10 entered).` };
      }
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(compact)) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, targetLength: 10, error: 'Invalid PAN format. Use 5 letters + 4 digits + 1 letter (e.g., ABCDE1234F).' };
      }
      return { valid: true, normalized: compact, formatted, masked, lastFour, enteredLength: 10, targetLength: 10 };
    }

    case 'voter_id': {
      if (!compact) {
        return { valid: false, normalized: '', formatted: '', masked: '', lastFour: '', enteredLength: 0, targetLength: 10, error: 'Enter your 10-character Voter ID (EPIC) number.' };
      }
      if (compact.length !== 10) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, targetLength: 10, error: `Voter ID must be exactly 10 characters (${compact.length}/10 entered).` };
      }
      if (!/^[A-Z]{3}[0-9]{7}$/.test(compact)) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, targetLength: 10, error: 'Invalid Voter ID format. Use 3 letters + 7 digits (e.g., ABC1234567).' };
      }
      return { valid: true, normalized: compact, formatted, masked, lastFour, enteredLength: 10, targetLength: 10 };
    }

    case 'driving_license': {
      if (!compact) {
        return { valid: false, normalized: '', formatted: '', masked: '', lastFour: '', enteredLength: 0, targetLength: 15, error: 'Enter your Driving License number.' };
      }
      if (compact.length < 15 || compact.length > 16) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, targetLength: 15, error: `Driving License must be 15–16 characters (${compact.length}/15 entered).` };
      }
      if (!/^[A-Z]{2}[0-9]{2}[0-9A-Z]{11,12}$/.test(compact)) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, targetLength: 15, error: 'Invalid DL format. Start with 2-letter state + 2-digit RTO (e.g., MP09 20200012345).' };
      }
      return { valid: true, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, targetLength: 15 };
    }

    case 'gst': {
      if (!compact) {
        return { valid: false, normalized: '', formatted: '', masked: '', lastFour: '', enteredLength: 0, targetLength: 15, error: 'Enter your 15-character GSTIN.' };
      }
      if (compact.length !== 15) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, targetLength: 15, error: `GSTIN must be exactly 15 characters (${compact.length}/15 entered).` };
      }
      const stateNum = Number(compact.slice(0, 2));
      if (!Number.isInteger(stateNum) || stateNum < 1 || stateNum > 38) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: 15, targetLength: 15, error: 'GSTIN state code (first 2 digits) must be between 01 and 38.' };
      }
      if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(compact)) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: 15, targetLength: 15, error: 'Invalid GSTIN format (e.g., 23ABCDE1234F1Z5 — 14th character must be Z).' };
      }
      return { valid: true, normalized: compact, formatted, masked, lastFour, enteredLength: 15, targetLength: 15 };
    }

    case 'udyam': {
      if (!compact) {
        return { valid: false, normalized: '', formatted: '', masked: '', lastFour: '', enteredLength: 0, targetLength: 16, error: 'Enter your Udyam registration number.' };
      }
      if (compact.length !== 16) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, targetLength: 16, error: `Udyam number must follow UDYAM-XX-00-0000000 (${compact.length}/16 chars entered).` };
      }
      if (!/^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(formatted)) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, targetLength: 16, error: 'Invalid Udyam format. Use UDYAM-XX-00-0000000 (e.g., UDYAM-MP-00-0012345).' };
      }
      return { valid: true, normalized: formatted, formatted, masked, lastFour, enteredLength: 16, targetLength: 16 };
    }

    case 'passport': {
      if (!compact) {
        return { valid: false, normalized: '', formatted: '', masked: '', lastFour: '', enteredLength: 0, targetLength: 8, error: 'Enter your 8-character Indian Passport number.' };
      }
      if (compact.length !== 8) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, targetLength: 8, error: `Passport number must be exactly 8 characters (${compact.length}/8 entered).` };
      }
      if (!/^[A-Z][0-9]{7}$/.test(compact)) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: 8, targetLength: 8, error: 'Invalid Passport format. Use 1 letter + 7 digits (e.g., M4829102).' };
      }
      return { valid: true, normalized: compact, formatted, masked, lastFour, enteredLength: 8, targetLength: 8 };
    }

    case 'trade_license': {
      if (!compact) {
        return { valid: false, normalized: '', formatted: '', masked: '', lastFour: '', enteredLength: 0, targetLength: 5, error: 'Enter your Trade License number.' };
      }
      if (compact.length < 5 || compact.length > 20) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, error: `Trade License must be 5–20 characters (${compact.length} entered).` };
      }
      const digitCount = (compact.match(/\d/g) || []).length;
      if (digitCount < 2 || /^([A-Z0-9])\1+$/.test(compact)) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, error: 'Enter a valid Trade License number (include at least 2 digits, e.g., TL-4829).' };
      }
      return { valid: true, normalized: formatted.trim(), formatted: formatted.trim(), masked, lastFour, enteredLength: compact.length };
    }

    case 'bank_passbook': {
      if (!compact) {
        return { valid: false, normalized: '', formatted: '', masked: '', lastFour: '', enteredLength: 0, error: 'Enter a 9–18 digit Bank Account No. or 11-char IFSC code.' };
      }
      const isDigitsOnly = /^\d+$/.test(compact);
      if (isDigitsOnly) {
        if (compact.length < 9 || compact.length > 18) {
          return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, targetLength: 12, error: `Bank Account number must be 9–18 digits (${compact.length} entered).` };
        }
        if (/^(\d)\1+$/.test(compact)) {
          return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, error: 'Please enter a valid Bank Account number (repeated digits not allowed).' };
        }
        return { valid: true, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length };
      }
      // Otherwise validate strictly as 11-char Indian IFSC code
      if (compact.length !== 11) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, targetLength: 11, error: `Enter 9–18 digits (Account No.) OR 11-char IFSC (${compact.length}/11 entered).` };
      }
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(compact)) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: 11, targetLength: 11, error: 'Invalid IFSC format. Use 4 letters + 0 + 6 chars (e.g., SBIN0001234).' };
      }
      return { valid: true, normalized: compact, formatted, masked, lastFour, enteredLength: 11, targetLength: 11 };
    }

    case 'other':
    default: {
      if (!compact) {
        return { valid: false, normalized: '', formatted: '', masked: '', lastFour: '', enteredLength: 0, error: 'Enter the document / certificate number.' };
      }
      if (compact.length < 4 || compact.length > 24) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, error: `Document number must be 4–24 characters (${compact.length} entered).` };
      }
      if (/^([A-Z0-9])\1+$/.test(compact)) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, error: 'Please enter a valid document number (repeated characters not allowed).' };
      }
      if (!/\d/.test(compact)) {
        return { valid: false, normalized: compact, formatted, masked, lastFour, enteredLength: compact.length, error: 'Document number must include at least 1 digit.' };
      }
      return { valid: true, normalized: formatted.trim(), formatted: formatted.trim(), masked, lastFour, enteredLength: compact.length };
    }
  }
}
