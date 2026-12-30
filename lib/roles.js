// Workspace roles. `guest` is the client/stakeholder role: like `viewer`
// it can read everything a member can read, but every write API rejects
// it server-side. The difference is intent (external client vs internal
// observer) and plan accounting (guests do not consume a paid seat).
export const ROLES = ["owner", "admin", "scrum_master", "developer", "qa", "viewer", "guest"];
// Roles an owner/admin may invite or assign. Ownership is never granted
// through invite/member routes.
export const INVITABLE_ROLES = ["admin", "scrum_master", "developer", "qa", "viewer", "guest"];
export const READ_ONLY_ROLES = ["viewer", "guest"];
export const ADMIN_ROLES = ["owner", "admin"];

export const isReadOnlyRole = (role) => READ_ONLY_ROLES.includes(role);
export const canWrite = (role) => Boolean(role) && !isReadOnlyRole(role);
export const isAdminRole = (role) => ADMIN_ROLES.includes(role);
