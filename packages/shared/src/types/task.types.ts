export type TTaskResponse = {
  _id: string;
  title: string;
  description?: string;
  project: string;
  assignees: string[];
  status: "todo" | "in-progress" | "done";
  priority: number;
  dueDate?: string;
  createdAt: string;
  updatedAt: string;
};
