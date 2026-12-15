export interface CreateStudentProfileInput {
  personId: string;
  institutionId: string;
  gender?: string;
  address?: string;
  emergencyContact: {
    name: string;
    relation: string;
    phone: string;
  };
}

export interface UpdateStudentProfileInput {
  studentId: string;
  gender?: string;
  address?: string;
  emergencyContact?: {
    name: string;
    relation: string;
    phone: string;
  };
  version: number;
}

export interface ChangeStudentStatusInput {
  studentId: string;
  newStatus: "withdrawn" | "transferred" | "graduated";
  reason: string;
}

export interface AssociateStudentInput {
  studentId: string;
  sectionId: string;
}

export interface ReassignStudentSectionInput {
  studentId: string;
  newSectionId: string;
  reason: string;
}

export interface ListStudentsBySectionInput {
  sectionId: string;
  periodId?: string;
}

export interface SearchStudentsInput {
  query: string;
  status?: "active" | "withdrawn" | "transferred" | "graduated";
}
