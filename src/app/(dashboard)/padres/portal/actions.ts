"use server";

import { protectedAction } from "@/lib/actions/protected";
import {
  getLinkedStudentsSchema,
  getStudentInfoForParentSchema,
} from "@/modules/parents/validators";
import {
  getLinkedStudents,
  getStudentInfoForParent,
} from "@/modules/parents/services/portal";

export const getLinkedStudentsAction = protectedAction(
  getLinkedStudentsSchema,
  "students:read-profile",
  async (_input, session) => {
    return getLinkedStudents(session.userId);
  }
);

export const getStudentInfoForParentAction = protectedAction(
  getStudentInfoForParentSchema,
  "students:read-profile",
  async (input, session) => {
    return getStudentInfoForParent(input.studentId, session.userId);
  }
);
