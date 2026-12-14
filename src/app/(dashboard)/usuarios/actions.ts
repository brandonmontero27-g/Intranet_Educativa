"use server";

import { protectedAction } from "@/lib/actions/protected";
import {
  createPersonSchema,
  updatePersonDocumentSchema,
} from "@/modules/identity/validators/person";
import {
  createUserAccountSchema,
  deactivateAccountSchema,
  reactivateAccountSchema,
  resendActivationSchema,
} from "@/modules/identity/validators/account";
import {
  createPerson,
  updatePersonDocument,
} from "@/modules/identity/services/person";
import { createUserAccount } from "@/modules/auth/services/user-account";
import {
  deactivateUserAccount,
  reactivateUserAccount,
} from "@/modules/auth/services/account-status";
import { resendActivationEmail } from "@/modules/auth/services/resend-activation";
import { ResendAdapter } from "@/lib/email/adapter";

function getEmailAdapter() {
  try {
    return new ResendAdapter();
  } catch {
    return null;
  }
}

export const createPersonAction = protectedAction(
  createPersonSchema,
  "persons:create",
  async (input, session) => {
    return createPerson(input, session.userId);
  }
);

export const updatePersonDocumentAction = protectedAction(
  updatePersonDocumentSchema,
  "persons:edit",
  async (input, session) => {
    return updatePersonDocument(input, session.userId);
  }
);

export const createUserAccountAction = protectedAction(
  createUserAccountSchema,
  "accounts:create",
  async (input, session) => {
    const adapter = getEmailAdapter();
    return createUserAccount(input, session.userId, adapter);
  }
);

export const deactivateUserAccountAction = protectedAction(
  deactivateAccountSchema,
  "accounts:deactivate",
  async (input, session) => {
    return deactivateUserAccount(input, session.userId);
  }
);

export const reactivateUserAccountAction = protectedAction(
  reactivateAccountSchema,
  "accounts:reactivate",
  async (input, session) => {
    return reactivateUserAccount(input, session.userId);
  }
);

export const resendActivationAction = protectedAction(
  resendActivationSchema,
  "accounts:create",
  async (input, session) => {
    const adapter = getEmailAdapter();
    return resendActivationEmail(input, session.userId, adapter);
  }
);
