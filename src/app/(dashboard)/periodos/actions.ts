"use server";

import { protectedAction } from "@/lib/actions/protected";
import {
  createAcademicPeriodSchema,
  activateAcademicPeriodSchema,
  closeAcademicPeriodSchema,
  createSubPeriodSchema,
} from "@/modules/academic-periods/validators";
import {
  createAcademicPeriod,
  activateAcademicPeriod,
  closeAcademicPeriod,
} from "@/modules/academic-periods/services/period";
import { createSubPeriod } from "@/modules/academic-periods/services/sub-period";

export const createAcademicPeriodAction = protectedAction(
  createAcademicPeriodSchema,
  "periods:manage",
  async (input, session) => {
    return createAcademicPeriod(input, session.userId);
  }
);

export const activateAcademicPeriodAction = protectedAction(
  activateAcademicPeriodSchema,
  "periods:manage",
  async (input, session) => {
    return activateAcademicPeriod(input, session.userId);
  }
);

export const closeAcademicPeriodAction = protectedAction(
  closeAcademicPeriodSchema,
  "periods:manage",
  async (input, session) => {
    return closeAcademicPeriod(input, session.userId);
  }
);

export const createSubPeriodAction = protectedAction(
  createSubPeriodSchema,
  "periods:manage",
  async (input, session) => {
    return createSubPeriod(input, session.userId);
  }
);
