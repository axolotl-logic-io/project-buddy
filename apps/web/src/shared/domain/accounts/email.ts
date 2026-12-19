import { z } from "zod";

// The longest address that mail can be delivered to (RFC 5321).
const MAX_EMAIL_LENGTH = 254;

// An address that looks deliverable, trimmed. Whatever else the form holds
// reads as an empty address, which this refuses.
const EMAIL_FIELD = z
  .string()
  .catch("")
  .transform((email) => email.trim())
  .pipe(z.email().max(MAX_EMAIL_LENGTH));

// The address as it is stored: without surrounding whitespace, in lower
// case. Addresses differing only in these are one address here, though the
// part before the @ may be case-sensitive by the standard; no common mail
// service treats it so.
function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export { EMAIL_FIELD, normalizeEmail };
