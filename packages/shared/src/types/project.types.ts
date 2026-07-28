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
