export type ActionSuccess<T = void> = {
  success: true;
  data: T;
};

export type ActionError = {
  success: false;
  error: string;
  details?: Record<string, string[]>;
};

export type ActionResult<T = void> = ActionSuccess<T> | ActionError;

export function ok<T>(data: T): ActionSuccess<T> {
  return { success: true, data };
}

export function fail(
  error: string,
  details?: Record<string, string[]>
): ActionError {
  return { success: false, error, ...(details && { details }) };
}

export class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export const ErrorCodes = {
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  VERSION_CONFLICT: "VERSION_CONFLICT",
  SYSTEM_ALREADY_INITIALIZED: "SYSTEM_ALREADY_INITIALIZED",
  INVALID_INIT_SECRET: "INVALID_INIT_SECRET",
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
  ACCOUNT_LOCKED: "ACCOUNT_LOCKED",
  EMAIL_EXISTS: "EMAIL_EXISTS",
  PERSON_HAS_ACCOUNT: "PERSON_HAS_ACCOUNT",
  DUPLICATE_DOCUMENT: "DUPLICATE_DOCUMENT",
  DOCUMENT_CONFLICT: "DOCUMENT_CONFLICT",
  LAST_SUPERADMIN: "LAST_SUPERADMIN",
  LAST_ROLE_ACTIVE_ACCOUNT: "LAST_ROLE_ACTIVE_ACCOUNT",
  ROLE_ALREADY_ASSIGNED: "ROLE_ALREADY_ASSIGNED",
  INVALID_STATUS_TRANSITION: "INVALID_STATUS_TRANSITION",
  ACTIVE_ASSOCIATIONS_EXIST: "ACTIVE_ASSOCIATIONS_EXIST",
  LINK_ALREADY_EXISTS: "LINK_ALREADY_EXISTS",
  NO_ACTIVE_PERIOD: "NO_ACTIVE_PERIOD",
  INSTITUTION_ALREADY_EXISTS: "INSTITUTION_ALREADY_EXISTS",
  DUPLICATE_GRADE: "DUPLICATE_GRADE",
  DUPLICATE_SECTION: "DUPLICATE_SECTION",
  LEVEL_DISABLED: "LEVEL_DISABLED",
  HAS_HISTORY: "HAS_HISTORY",
  INSTITUTION_MISMATCH: "INSTITUTION_MISMATCH",
  TOKEN_INVALID: "TOKEN_INVALID",
  TOKEN_EXPIRED: "TOKEN_EXPIRED",
} as const;
