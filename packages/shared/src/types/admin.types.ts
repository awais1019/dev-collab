// User-shaped responses use `id`, not `_id` — matching the existing
// TAuthUser convention (every place a User doc is serialized elsewhere in
// this codebase maps `user._id.toString()` -> `id`). Every OTHER resource
// type in this codebase uses `_id`; this is a deliberate, precedented
// exception for User specifically, not an inconsistency.
export type TAdminUserResponse = {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  isActive: boolean;
  createdAt: string;
};

// denormalized admin oversight row — deliberately NOT the same shape as
// TTeamResponse (whose `owner` field is a plain string id for its existing
// consumers). This view wants the owner's name and a member count without
// a full members.user populate.
export type TAdminTeamResponse = {
  _id: string;
  name: string;
  ownerId: string;
  ownerName: string;
  memberCount: number;
  createdAt: string;
};

export type TAdminStatsResponse = {
  totalUsers: number;
  totalTeams: number;
  totalProjects: number;
  totalTasks: number;
};
