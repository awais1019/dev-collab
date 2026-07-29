import { Types } from "mongoose";
import { Project } from "../models/project.model.js";
import { Task } from "../models/task.model.js";

const WEEKS_BACK = 8;

// Monday-anchored week bucket containing `date`, as UTC midnight — matches
// $dateTrunc's own week-start semantics below, so JS-side bucket keys line
// up exactly with the aggregation's Date keys.
function startOfWeek(date: Date): Date {
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? 6 : day - 1;
  d.setUTCDate(d.getUTCDate() - diffToMonday);
  return d;
}

export async function getTeamAnalytics(teamId: string | Types.ObjectId) {
  // Fetched once, reused for every metric below: gives us both the project
  // id list (every metric's $match) and the titles for projectBreakdown —
  // deliberately INCLUDES archived projects (status filter omitted), since
  // historical analytics shouldn't disappear when a project is archived.
  const projects = await Project.find({ team: teamId }).select("_id title");
  const projectIds = projects.map((p) => p._id);

  const [statusRows, priorityRows, completedRows, overdueCount, breakdownRows] =
    await Promise.all([
      Task.aggregate([
        { $match: { project: { $in: projectIds } } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        { $match: { project: { $in: projectIds } } },
        { $group: { _id: "$priority", count: { $sum: 1 } } },
      ]),
      (() => {
        const earliestWeekStart = startOfWeek(new Date());
        earliestWeekStart.setUTCDate(
          earliestWeekStart.getUTCDate() - 7 * (WEEKS_BACK - 1),
        );
        return Task.aggregate([
          {
            $match: {
              project: { $in: projectIds },
              status: "done",
              updatedAt: { $gte: earliestWeekStart },
            },
          },
          {
            // $dateTrunc truncates each updatedAt down to the Monday that
            // starts its week and returns a real Date — chosen over
            // $isoWeek/$week, which return a bare 1-53 integer: that's
            // year-ambiguous (week 1 of two different years collide) and
            // doesn't sort chronologically across a year boundary on its
            // own. A truncated Date IS the weekStart we return to the
            // client, and $sort on it is a plain chronological sort.
            $group: {
              _id: {
                $dateTrunc: {
                  date: "$updatedAt",
                  unit: "week",
                  startOfWeek: "Monday",
                },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ]);
      })(),
      Task.countDocuments({
        project: { $in: projectIds },
        dueDate: { $lt: new Date() },
        status: { $ne: "done" },
      }),
      Task.aggregate([
        { $match: { project: { $in: projectIds } } },
        {
          $group: {
            _id: "$project",
            taskCount: { $sum: 1 },
            completedCount: {
              $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] },
            },
          },
        },
      ]),
    ]);

  // --- normalize taskCountByStatus: aggregation only returns statuses that
  // actually occur, so 0-fill the rest into a fixed-shape object.
  const taskCountByStatus = { todo: 0, "in-progress": 0, done: 0 };
  for (const row of statusRows as { _id: string; count: number }[]) {
    if (row._id in taskCountByStatus) {
      (taskCountByStatus as Record<string, number>)[row._id] = row.count;
    }
  }

  // --- normalize taskCountByPriority: 0-fill every priority 1-5.
  const priorityCounts = new Map(
    (priorityRows as { _id: number; count: number }[]).map((r) => [
      r._id,
      r.count,
    ]),
  );
  const taskCountByPriority = Array.from({ length: 5 }, (_, i) => ({
    priority: i + 1,
    count: priorityCounts.get(i + 1) ?? 0,
  }));

  // --- normalize completedPerWeek: 0-fill all 8 week buckets (aggregation
  // omits weeks with zero completions) so the client always gets a clean,
  // fixed-length series to plot.
  const completedByWeek = new Map(
    (completedRows as { _id: Date; count: number }[]).map((r) => [
      r._id.toISOString(),
      r.count,
    ]),
  );
  const thisWeekStart = startOfWeek(new Date());
  const completedPerWeek = Array.from({ length: WEEKS_BACK }, (_, i) => {
    const weekStart = new Date(thisWeekStart);
    weekStart.setUTCDate(weekStart.getUTCDate() - 7 * (WEEKS_BACK - 1 - i));
    return {
      weekStart: weekStart.toISOString(),
      count: completedByWeek.get(weekStart.toISOString()) ?? 0,
    };
  });

  // --- projectBreakdown: merged in JS rather than joined via $lookup —
  // project titles are already in memory from the fetch above (needed for
  // projectIds regardless), so a $lookup would re-query the projects
  // collection for data we're already holding. The merge is also what lets
  // 0-task projects appear in the response (driven off `projects`, not off
  // which projects happen to have a task group), which a task-side $group
  // alone would silently omit.
  const breakdownByProject = new Map(
    (
      breakdownRows as {
        _id: Types.ObjectId;
        taskCount: number;
        completedCount: number;
      }[]
    ).map((r) => [r._id.toString(), r]),
  );
  const projectBreakdown = projects.map((p) => {
    const row = breakdownByProject.get(p._id.toString());
    return {
      projectId: p._id.toString(),
      projectTitle: p.title,
      taskCount: row?.taskCount ?? 0,
      completedCount: row?.completedCount ?? 0,
    };
  });

  return {
    taskCountByStatus,
    taskCountByPriority,
    completedPerWeek,
    overdueCount,
    projectBreakdown,
  };
}
