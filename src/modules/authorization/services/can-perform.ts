import { prisma } from "@/lib/db/client";

export interface CanPerformResult {
  allowed: boolean;
  grantingRole?: string;
  reason?: string;
}

export async function canPerform(
  userId: string,
  action: string
): Promise<CanPerformResult> {
  const userRolesWithPermissions = await prisma.userRole.findMany({
    where: {
      userId,
      revokedAt: null,
    },
    include: {
      role: {
        include: {
          rolePermissions: {
            include: {
              permission: true,
            },
          },
        },
      },
    },
  });

  if (userRolesWithPermissions.length === 0) {
    return { allowed: false, reason: "No active roles" };
  }

  for (const userRole of userRolesWithPermissions) {
    const hasPermission = userRole.role.rolePermissions.some(
      (rp) => rp.permission.code === action
    );
    if (hasPermission) {
      return { allowed: true, grantingRole: userRole.role.name };
    }
  }

  return { allowed: false, reason: "No matching permission" };
}
