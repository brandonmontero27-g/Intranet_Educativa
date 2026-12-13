"use server";

import { protectedAction } from "@/lib/actions/protected";
import {
  createInstitutionSchema,
  updateInstitutionSchema,
  setEducationLevelsSchema,
  createGradeSchema,
  deactivateGradeSchema,
  createSectionSchema,
  deactivateSectionSchema,
} from "@/modules/institution/validators";
import {
  createInstitution,
  updateInstitution,
} from "@/modules/institution/services/institution";
import { setEducationLevels } from "@/modules/institution/services/education-levels";
import {
  createGrade,
  deactivateGrade,
} from "@/modules/institution/services/grades";
import {
  createSection,
  deactivateSection,
} from "@/modules/institution/services/sections";

export const createInstitutionAction = protectedAction(
  createInstitutionSchema,
  "institution:edit",
  async (input, session) => {
    return createInstitution(input, session.userId);
  }
);

export const updateInstitutionAction = protectedAction(
  updateInstitutionSchema,
  "institution:edit",
  async (input, session) => {
    return updateInstitution(input, session.userId);
  }
);

export const setEducationLevelsAction = protectedAction(
  setEducationLevelsSchema,
  "institution:manage-levels",
  async (input, session) => {
    return setEducationLevels(input, session.userId);
  }
);

export const createGradeAction = protectedAction(
  createGradeSchema,
  "institution:manage-levels",
  async (input, session) => {
    return createGrade(input, session.userId);
  }
);

export const deactivateGradeAction = protectedAction(
  deactivateGradeSchema,
  "institution:manage-levels",
  async (input, session) => {
    return deactivateGrade(input, session.userId);
  }
);

export const createSectionAction = protectedAction(
  createSectionSchema,
  "institution:manage-levels",
  async (input, session) => {
    return createSection(input, session.userId);
  }
);

export const deactivateSectionAction = protectedAction(
  deactivateSectionSchema,
  "institution:manage-levels",
  async (input, session) => {
    return deactivateSection(input, session.userId);
  }
);
