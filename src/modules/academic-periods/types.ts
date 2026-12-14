import type { z } from "zod";
import type {
  createAcademicPeriodSchema,
  activateAcademicPeriodSchema,
  closeAcademicPeriodSchema,
  createSubPeriodSchema,
} from "./validators";

export type CreateAcademicPeriodInput = z.infer<
  typeof createAcademicPeriodSchema
>;
export type ActivateAcademicPeriodInput = z.infer<
  typeof activateAcademicPeriodSchema
>;
export type CloseAcademicPeriodInput = z.infer<
  typeof closeAcademicPeriodSchema
>;
export type CreateSubPeriodInput = z.infer<typeof createSubPeriodSchema>;

export interface CloseResult {
  studentAssociations: number;
  teacherAssignments: number;
  tutoringAssignments: number;
}
