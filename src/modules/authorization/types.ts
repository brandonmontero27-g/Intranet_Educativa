export interface AssignRoleInput {
  userId: string;
  roleId: string;
}

export interface RevokeRoleInput {
  userId: string;
  roleId: string;
}

export interface CanPerformInput {
  userId: string;
  action: string;
  resourceId?: string;
  context?: {
    sectionId?: string;
    studentId?: string;
    periodId?: string;
  };
}

export interface CanPerformResult {
  allowed: boolean;
  grantingRole?: string;
  reason?: string;
}

export interface EffectivePermissions {
  permissions: string[];
  contextualAccess: {
    sections: string[];
    students: string[];
  };
}

export interface UserRoleView {
  id: string;
  roleId: string;
  roleName: string;
  roleDisplayName: string;
  assignedAt: Date;
  assignedByName: string;
  revokedAt: Date | null;
}
