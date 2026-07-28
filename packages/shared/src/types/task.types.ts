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
