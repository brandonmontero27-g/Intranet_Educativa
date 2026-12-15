"use server";

import { protectedAction } from "@/lib/actions/protected";
import {
  createStaffProfileSchema,
  changeStaffStatusSchema,
  getStaffProfileSchema,
  searchStaffSchema,
} from "@/modules/teachers/validators";
import { createStaffProfile } from "@/modules/teachers/services/staff";
import { changeStaffStatus } from "@/modules/teachers/services/status";
import {
  getStaffProfile as getStaffProfileService,
  searchStaff,
} from "@/modules/teachers/services/query";

export const createStaffProfileAction = protectedAction(
  createStaffProfileSchema,
  "staff:create",
  async (input, session) => {
    return createStaffProfile(input, session.userId);
  }
);

export const changeStaffStatusAction = protectedAction(
  changeStaffStatusSchema,
  "staff:manage-status",
  async (input, session) => {
    return changeStaffStatus(input, session.userId);
  }
);

export const getStaffProfileAction = protectedAction(
  getStaffProfileSchema,
  "staff:list",
  async (input, session) => {
    return getStaffProfileService(input.staffId, session.userId);
  }
);

export const searchStaffAction = protectedAction(
  searchStaffSchema,
  "staff:list",
  async (input, session) => {
    return searchStaff(input.query, input.status, session.userId);
  }
);
