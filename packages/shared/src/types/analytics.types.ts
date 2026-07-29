export type TAnalyticsResponse = {
  taskCountByStatus: {
    todo: number;
    "in-progress": number;
    done: number;
  };
  taskCountByPriority: { priority: number; count: number }[];
  completedPerWeek: { weekStart: string; count: number }[];
  overdueCount: number;
  projectBreakdown: {
    projectId: string;
    projectTitle: string;
    taskCount: number;
    completedCount: number;
  }[];
};
