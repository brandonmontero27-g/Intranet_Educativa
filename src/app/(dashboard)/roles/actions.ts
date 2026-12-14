"use server";

import { protectedAction } from "@/lib/actions/protected";
import {
  assignRoleSchema,
  revokeRoleSchema,
} from "@/modules/authorization/validators";
import { assignRole, revokeRole } from "@/modules/authorization/services/roles";
import {
  assignTutorSchema,
  reassignTutorSchema,
  removeTutorSchema,
} from "@/modules/tutoring/validators";
import {
  assignTutor,
  reassignTutor,
  removeTutor,
} from "@/modules/tutoring/services/tutoring";

export const assignRoleAction = protectedAction(
  assignRoleSchema,
  "roles:assign",
  async (input, session) => {
    return assignRole(input, session.userId);
  }
);

export const revokeRoleAction = protectedAction(
  revokeRoleSchema,
  "roles:revoke",
  async (input, session) => {
    return revokeRole(input, session.userId);
  }
);

export const assignTutorAction = protectedAction(
  assignTutorSchema,
  "tutoring:assign",
  async (input, session) => {
    return assignTutor(input, session.userId);
  }
);

export const reassignTutorAction = protectedAction(
  reassignTutorSchema,
  "tutoring:assign",
  async (input, session) => {
    return reassignTutor(input, session.userId);
  }
);

export const removeTutorAction = protectedAction(
  removeTutorSchema,
  "tutoring:assign",
  async (input, session) => {
    return removeTutor(input, session.userId);
  }
);
