export interface AssignTutorInput {
  userId: string;
  sectionId: string;
}

export interface ReassignTutorInput {
  sectionId: string;
  newUserId: string;
  reason: string;
}

export interface RemoveTutorInput {
  sectionId: string;
  reason: string;
}

export interface TutoringAssignmentView {
  id: string;
  userId: string;
  userName: string;
  sectionId: string;
  sectionName: string;
  gradeName: string;
  levelName: string;
  periodName: string;
  startDate: Date;
  endDate: Date | null;
  status: string;
}
