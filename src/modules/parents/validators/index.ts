import { z } from "zod";

export const createParentProfileSchema = z.object({
  personId: z.string().uuid(),
  institutionId: z.string().uuid(),
  email: z.string().email().max(254).optional(),
  phone: z.string().max(20).optional(),
});

export const requestLinkSchema = z.object({
  parentId: z.string().uuid(),
  studentId: z.string().uuid(),
  relationshipType: z.enum(["father", "mother", "legal_guardian", "other"]),
});

export const reviewLinkSchema = z.object({
  linkId: z.string().uuid(),
});

export const approveLinkSchema = z.object({
  linkId: z.string().uuid(),
});

export const rejectLinkSchema = z.object({
  linkId: z.string().uuid(),
  reason: z.string().min(1).max(1000),
});

export const revokeLinkSchema = z.object({
  linkId: z.string().uuid(),
  reason: z.string().min(1).max(1000),
});

export const getParentProfileSchema = z.object({
  parentId: z.string().uuid(),
});

export const searchParentsSchema = z.object({
  query: z.string().max(200).default(""),
});

export const getPendingLinksSchema = z.object({}).optional();

export const getLinkedStudentsSchema = z.object({}).optional();

export const getStudentInfoForParentSchema = z.object({
  studentId: z.string().uuid(),
});
