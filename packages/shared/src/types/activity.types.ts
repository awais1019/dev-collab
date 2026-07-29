export type TActivityLogResponse = {
  _id: string;
  entityType: "Task" | "Project" | "Team" | "Comment";
  entityId: string;
  action: string;
  actor: string;
  actorName: string;
  metadata: Record<string, unknown>;
  createdAt: string;
};
