export type TTeamMemberResponse = {
  user: string | { _id: string; name: string; email: string; avatarUrl?: string };
  role: 'admin' | 'member';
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