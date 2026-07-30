export type TAttachmentResponse = {
  _id: string;
  filename: string;
  originalName: string;
  url: string;
  mimetype: string;
  size: number;
  uploadedBy: string;
  uploadedAt: string;
};

export type TTaskResponse = {
  _id: string;
  title: string;
  description?: string;
  project: string;
  assignees: string[];
  status: "todo" | "in-progress" | "done";
  priority: number;
  dueDate?: string;
  attachments: TAttachmentResponse[];
  createdAt: string;
  updatedAt: string;
};

// list-row shape for GET /api/projects/:projectId/tasks (Kanban board +
// Task List view) — replaces the full embedded `attachments` array with a
// plain count (cheap either way, embedded array is already on the doc) and
// adds a genuinely new `commentCount` (comments live in a separate
// collection, computed via $lookup). Deliberately NOT a superset of
// TTaskResponse (it drops `attachments`) — TaskFormModal.vue's `task` prop
// is narrowed to the fields both shapes actually share, rather than forcing
// this into a superset the way Teams/Projects' list-item types are.
export type TTaskListItemResponse = Omit<TTaskResponse, "attachments"> & {
  attachmentCount: number;
  commentCount: number;
};

export type TTaskListResponse = {
  tasks: TTaskListItemResponse[];
  total: number;
  page: number;
  pageSize: number;
};
