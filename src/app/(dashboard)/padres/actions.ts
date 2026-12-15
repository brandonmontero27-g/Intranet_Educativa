"use server";

import { protectedAction } from "@/lib/actions/protected";
import {
  createParentProfileSchema,
  requestLinkSchema,
  reviewLinkSchema,
  approveLinkSchema,
  rejectLinkSchema,
  revokeLinkSchema,
  getParentProfileSchema,
  searchParentsSchema,
  getPendingLinksSchema,
} from "@/modules/parents/validators";
import { createParentProfile } from "@/modules/parents/services/parent";
import {
  requestLink,
  reviewLink,
  approveLink,
  rejectLink,
  revokeLink,
} from "@/modules/parents/services/link";
import {
  getParentProfile as getParentProfileService,
  searchParents,
  getPendingLinks as getPendingLinksService,
} from "@/modules/parents/services/query";

export const createParentProfileAction = protectedAction(
  createParentProfileSchema,
  "parents:create",
  async (input, session) => {
    return createParentProfile(input, session.userId);
  }
);

export const requestLinkAction = protectedAction(
  requestLinkSchema,
  "parents:create",
  async (input, session) => {
    return requestLink(input, session.userId);
  }
);

export const reviewLinkAction = protectedAction(
  reviewLinkSchema,
  "parents:review-link",
  async (input, session) => {
    return reviewLink(input, session.userId);
  }
);

export const approveLinkAction = protectedAction(
  approveLinkSchema,
  "parents:review-link",
  async (input, session) => {
    return approveLink(input, session.userId);
  }
);

export const rejectLinkAction = protectedAction(
  rejectLinkSchema,
  "parents:review-link",
  async (input, session) => {
    return rejectLink(input, session.userId);
  }
);

export const revokeLinkAction = protectedAction(
  revokeLinkSchema,
  "parents:revoke-link",
  async (input, session) => {
    return revokeLink(input, session.userId);
  }
);

export const getParentProfileAction = protectedAction(
  getParentProfileSchema,
  "parents:list",
  async (input, session) => {
    return getParentProfileService(input.parentId, session.userId);
  }
);

export const searchParentsAction = protectedAction(
  searchParentsSchema,
  "parents:list",
  async (input, session) => {
    return searchParents(input.query, session.userId);
  }
);

export const getPendingLinksAction = protectedAction(
  getPendingLinksSchema,
  "parents:review-link",
  async (_input, session) => {
    return getPendingLinksService(session.userId);
  }
);
