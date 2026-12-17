import { Role } from '../generated/prisma/enums';

// The rules for anything shared with users, each with a role on it (USER, MOD, ADMIN): memos,
// and shopping lists next. Whoever creates one is its author and is assigned as its ADMIN. They
// decide only yes or no: each service throws its own error codes. The README's table documents
// them; change both together.

/** The caller's relation to a shared item: their role on it, if they have one, and whether they wrote it. */
export type SharedAccess = { role?: Role; isAuthor: boolean };

/** An assignment as the rules need it, with internal ids. */
export type Assignment = { userId: number; assignedById: number; role: Role };

/** Its author and its MODs and ADMINs may edit it. */
export const canEdit = ({ role, isAuthor }: SharedAccess): boolean =>
  isAuthor || role === Role.MOD || role === Role.ADMIN;

/** Its author and its ADMINs may delete it. */
export const canDelete = ({ role, isAuthor }: SharedAccess): boolean =>
  isAuthor || role === Role.ADMIN;

/** Its ADMINs and MODs may assign it to other users. */
export const canAssign = (role: Role): boolean => role === Role.ADMIN || role === Role.MOD;

/** The role an assigner may give: its ADMINs any, its MODs only USER. */
export const canGiveRole = (assignerRole: Role, role: Role): boolean =>
  assignerRole === Role.ADMIN || role === Role.USER;

/** How much each role allows; no role ranks below USER. */
const roleRank = (role?: Role) => (role ? [Role.USER, Role.MOD, Role.ADMIN].indexOf(role) : -1);

/**
 * Whether the caller may remove someone's assignment, other than the author's, which nobody may
 * remove (the services check that first). Anyone may remove their own (leave), and ones they
 * made if their role is at least as high as the assignee's. ADMINs may remove any, and MODs
 * those with the USER role.
 */
export const canRemoveAssignment = (
  { role }: Pick<SharedAccess, 'role'>,
  callerId: number,
  target: Assignment,
): boolean => {
  if (target.userId === callerId) return true;
  if (target.assignedById === callerId && roleRank(role) >= roleRank(target.role)) {
    return true;
  }
  if (role === Role.ADMIN) return true;
  return role === Role.MOD && target.role === Role.USER;
};
