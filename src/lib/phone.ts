// Synchronized verbatim with firebase-blueprint.json and firestore.rules
export const PHONE_FORMATTED_REGEX = /^\([0-9]{2}\) [0-9]{4,5}-[0-9]{4}$/;
export const PHONE_DIGITS_REGEX = /^[0-9]{10,11}$/;
export const PHONE_FORMATTED_MAX_LENGTH = 15;
export const PHONE_DIGITS_MAX_LENGTH = 11;

export function stripPhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, PHONE_DIGITS_MAX_LENGTH);
}

export function formatBrazilianPhone(raw: string): string {
  const digits = stripPhoneDigits(raw);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function isValidBrazilianPhone(formatted: string, digits: string): boolean {
  return (
    formatted.length >= 14 &&
    formatted.length <= PHONE_FORMATTED_MAX_LENGTH &&
    PHONE_FORMATTED_REGEX.test(formatted) &&
    digits.length >= 10 &&
    digits.length <= PHONE_DIGITS_MAX_LENGTH &&
    PHONE_DIGITS_REGEX.test(digits)
  );
}
