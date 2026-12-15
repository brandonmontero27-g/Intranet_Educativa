export interface CreateParentProfileInput {
  personId: string;
  institutionId: string;
  email?: string;
  phone?: string;
}

export interface RequestLinkInput {
  parentId: string;
  studentId: string;
  relationshipType: "father" | "mother" | "legal_guardian" | "other";
}

export interface ReviewLinkInput {
  linkId: string;
}

export interface ApproveLinkInput {
  linkId: string;
}

export interface RejectLinkInput {
  linkId: string;
  reason: string;
}

export interface RevokeLinkInput {
  linkId: string;
  reason: string;
}
