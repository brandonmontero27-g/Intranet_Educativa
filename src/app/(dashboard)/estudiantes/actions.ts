"use server";

import { protectedAction } from "@/lib/actions/protected";
import {
  createStudentProfileSchema,
  updateStudentProfileSchema,
  changeStudentStatusSchema,
  associateStudentSchema,
  reassignStudentSectionSchema,
  listStudentsBySectionSchema,
  getStudentProfileSchema,
  searchStudentsSchema,
} from "@/modules/students/validators";
import {
  createStudentProfile,
  updateStudentProfile,
} from "@/modules/students/services/student";
import { changeStudentStatus } from "@/modules/students/services/student-status";
import {
  associateStudentToSection,
  reassignStudentSection,
} from "@/modules/students/services/association";
import {
  listStudentsBySection,
  getStudentProfile as getStudentProfileService,
  searchStudents,
} from "@/modules/students/services/query";

export const createStudentProfileAction = protectedAction(
  createStudentProfileSchema,
  "students:create",
  async (input, session) => {
    return createStudentProfile(input, session.userId);
  }
);

export const updateStudentProfileAction = protectedAction(
  updateStudentProfileSchema,
  "students:edit",
  async (input, session) => {
    return updateStudentProfile(input, session.userId);
  }
);

export const changeStudentStatusAction = protectedAction(
  changeStudentStatusSchema,
  "students:manage-status",
  async (input, session) => {
    return changeStudentStatus(input, session.userId);
  }
);

export const associateStudentAction = protectedAction(
  associateStudentSchema,
  "students:assign-section",
  async (input, session) => {
    return associateStudentToSection(input, session.userId);
  }
);

export const reassignStudentSectionAction = protectedAction(
  reassignStudentSectionSchema,
  "students:assign-section",
  async (input, session) => {
    return reassignStudentSection(input, session.userId);
  }
);

export const listStudentsBySectionAction = protectedAction(
  listStudentsBySectionSchema,
  "students:list",
  async (input, session) => {
    return listStudentsBySection(
      input.sectionId,
      input.periodId,
      session.userId
    );
  }
);

export const getStudentProfileAction = protectedAction(
  getStudentProfileSchema,
  "students:read-profile",
  async (input, session) => {
    return getStudentProfileService(input.studentId, session.userId);
  }
);

export const searchStudentsAction = protectedAction(
  searchStudentsSchema,
  "students:list",
  async (input, session) => {
    return searchStudents(input.query, input.status, session.userId);
  }
);
