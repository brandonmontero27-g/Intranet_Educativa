export interface CreateTeacherProfileInput {
  personId: string;
  institutionId: string;
  email?: string;
  phone?: string;
  specialty?: string;
}

export interface CreateStaffProfileInput {
  personId: string;
  institutionId: string;
  email?: string;
  phone?: string;
  position: string;
}

export interface ChangeTeacherStatusInput {
  teacherId: string;
  newStatus: "inactive" | "on_leave" | "active";
  reason: string;
}

export interface ChangeStaffStatusInput {
  staffId: string;
  newStatus: "inactive" | "on_leave" | "active";
  reason: string;
}

export interface AssignTeacherToSectionInput {
  teacherId: string;
  sectionId: string;
}

export interface ReassignTeacherSectionInput {
  teacherId: string;
  currentSectionId: string;
  newSectionId: string;
  reason: string;
}

export interface RemoveTeacherFromSectionInput {
  teacherId: string;
  sectionId: string;
  reason: string;
}
