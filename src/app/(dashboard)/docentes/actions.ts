"use server";

import { protectedAction } from "@/lib/actions/protected";
import {
  createTeacherProfileSchema,
  changeTeacherStatusSchema,
  assignTeacherToSectionSchema,
  reassignTeacherSectionSchema,
  removeTeacherFromSectionSchema,
  getTeacherProfileSchema,
  searchTeachersSchema,
} from "@/modules/teachers/validators";
import { createTeacherProfile } from "@/modules/teachers/services/teacher";
import { changeTeacherStatus } from "@/modules/teachers/services/status";
import {
  assignTeacherToSection,
  reassignTeacherSection,
  removeTeacherFromSection,
} from "@/modules/teachers/services/assignment";
import {
  getTeacherProfile as getTeacherProfileService,
  searchTeachers,
} from "@/modules/teachers/services/query";

export const createTeacherProfileAction = protectedAction(
  createTeacherProfileSchema,
  "teachers:create",
  async (input, session) => {
    return createTeacherProfile(input, session.userId);
  }
);

export const changeTeacherStatusAction = protectedAction(
  changeTeacherStatusSchema,
  "teachers:manage-status",
  async (input, session) => {
    return changeTeacherStatus(input, session.userId);
  }
);

export const assignTeacherToSectionAction = protectedAction(
  assignTeacherToSectionSchema,
  "teachers:assign-section",
  async (input, session) => {
    return assignTeacherToSection(input, session.userId);
  }
);

export const reassignTeacherSectionAction = protectedAction(
  reassignTeacherSectionSchema,
  "teachers:assign-section",
  async (input, session) => {
    return reassignTeacherSection(input, session.userId);
  }
);

export const removeTeacherFromSectionAction = protectedAction(
  removeTeacherFromSectionSchema,
  "teachers:assign-section",
  async (input, session) => {
    return removeTeacherFromSection(input, session.userId);
  }
);

export const getTeacherProfileAction = protectedAction(
  getTeacherProfileSchema,
  "teachers:list",
  async (input, session) => {
    return getTeacherProfileService(input.teacherId, session.userId);
  }
);

export const searchTeachersAction = protectedAction(
  searchTeachersSchema,
  "teachers:list",
  async (input, session) => {
    return searchTeachers(input.query, input.status, session.userId);
  }
);
