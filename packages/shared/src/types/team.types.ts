export type TTeamMemberResponse = {
  user:
    string | { _id: string; name: string; email: string; avatarUrl?: string };
  role: "admin" | "member";
  _id: string;
};

export type TTeamResponse = {
  _id: string;
  name: string;
  owner: string;
  members: TTeamMemberResponse[];
  createdAt: string;
  updatedAt: string;
};

// narrower list-item shape (no full members array — memberCount/
// projectCount cover what the list UI needs) for the paginated
// GET /api/teams response. Distinct from TTeamResponse (the single-team
// detail shape returned by create/update/get/:id).
export type TTeamListItemResponse = {
  _id: string;
  name: string;
  owner: string;
  ownerName: string;
  memberCount: number;
  projectCount: number;
  createdAt: string;
  updatedAt: string;
};

export type TTeamListResponse = {
  teams: TTeamListItemResponse[];
  total: number;
  page: number;
  pageSize: number;
};

// candidate users for the add-member picker — same shape TTeamMemberResponse's
// populated `user` already uses.
export type TEligibleUserResponse = {
  _id: string;
  name: string;
  email: string;
  avatarUrl?: string;
};
