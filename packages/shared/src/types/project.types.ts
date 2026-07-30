export type TProjectResponse = {
  _id: string;
  title: string;
  description?: string;
  team: string;
  owner: string;
  status: "active" | "archived";
  createdAt: string;
  updatedAt: string;
};

// list-row shape for GET /api/teams/:teamId/projects — an intersection
// (strict superset) of TProjectResponse, not a separate shape, so a list
// item can flow straight into ProjectFormModal's `project?: TProjectResponse`
// edit prop with no mapping. Denormalized ownerName + taskCount mirror how
// Teams' TTeamListItemResponse adds ownerName + projectCount.
export type TProjectListItemResponse = TProjectResponse & {
  ownerName: string;
  taskCount: number;
};

export type TProjectListResponse = {
  projects: TProjectListItemResponse[];
  total: number;
  page: number;
  pageSize: number;
};
