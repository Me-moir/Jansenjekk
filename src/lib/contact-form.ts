export const EMPTY_CONTACT_FORM = {
  lastName: "",
  firstName: "",
  email: "",
  reason: "",
  message: "",
};

export type ContactField = keyof typeof EMPTY_CONTACT_FORM;
export type ContactValues = Record<ContactField, string>;
export type ContactErrors = Partial<Record<ContactField, string>>;
export const CONTACT_FIELDS = Object.keys(EMPTY_CONTACT_FORM) as ContactField[];

export const CONTACT_LIMITS: Record<ContactField, number> = {
  lastName: 100,
  firstName: 100,
  email: 254,
  reason: 200,
  message: 5000,
};

const NAME_RE = /^[\p{L}][\p{L}\p{M} '’.-]*$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateContactField(field: ContactField, raw: string): string | undefined {
  const value = raw.trim();
  const limit = CONTACT_LIMITS[field];
  if (raw.includes("\0")) return "Remove unsupported characters.";
  if (value.length > limit) return `Use ${limit} characters or fewer.`;
  switch (field) {
    case "lastName":
      if (!value) return "Last name is required.";
      if (!NAME_RE.test(value)) return "Enter a valid last name.";
      break;
    case "firstName":
      if (!value) return "First name is required.";
      if (!NAME_RE.test(value)) return "Enter a valid first name.";
      break;
    case "email":
      if (!value) return "Email is required.";
      if (!EMAIL_RE.test(value)) return "Enter a valid email address.";
      break;
    case "reason":
      if (!value) return "Reason is required.";
      if (value.length < 2) return "Enter a brief reason.";
      break;
  }
}
