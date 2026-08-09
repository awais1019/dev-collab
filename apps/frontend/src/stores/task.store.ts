import { ref } from "vue";
import { defineStore } from "pinia";
import { toast } from "vue-sonner";
import type {
  TTaskResponse,
  TTaskListItemResponse,
  CreateTaskInput,
  UpdateTaskInput,
} from "@dev-collab/shared";
import {
  fetchTasksRequest,
  fetchTaskByIdRequest,
  createTaskRequest,
  updateTaskRequest,
  changeStatusRequest,
  changeAssigneesRequest,
  deleteTaskRequest,
  downloadAttachmentRequest,
} from "../services/task.service.js";

type SortBy = "title" | "priority" | "dueDate" | "createdAt";
type SortOrder = "asc" | "desc";
type StatusFilter = "todo" | "in-progress" | "done";

// the store's own default when a caller omits pageSize — see fetchTasks'
// reset-not-preserve comment below for why this needs a name. TaskBoard
// deliberately passes its own 100 to request "everything."
const DEFAULT_PAGE_SIZE = 20;

export const useTaskStore = defineStore("task", () => {
  // list-item shape — feeds BOTH TaskBoard (Kanban) and TaskListView
  // (table). currentTask stays the full TTaskResponse detail shape (used by
  // TaskDetailView) — the two are intentionally different types, mirroring
  // the split between TTaskResponse and TTaskListItemResponse.
  const tasks = ref<TTaskListItemResponse[]>([]);
  const total = ref(0);
  const page = ref(1);
  const pageSize = ref(DEFAULT_PAGE_SIZE);
  const currentTask = ref<TTaskResponse | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);
  // see team.store.ts's hasLoaded for why this exists.
  const hasLoaded = ref(false);

  // remembers the last fetch's project+search+sort+status, so mutations
  // (create/update/status/assignees/delete/attachments) can refetch the
  // current page/filter afterward — same pattern as team.store.ts/
  // project.store.ts. Whichever of TaskBoard/TaskListView is currently
  // mounted is the one that last called fetchTasks, so refetching here
  // always reflects that view's own expectations (Board: everything,
  // List: its current page/filter). A no-op guard covers the case where a
  // mutation happens from TaskDetailView with no board/list fetch yet made
  // this session (e.g. direct navigation to a task URL).
  let lastProjectId: string | undefined;
  let lastSearch: string | undefined;
  let lastSortBy: SortBy = "createdAt";
  let lastSortOrder: SortOrder = "desc";
  let lastStatus: StatusFilter | undefined;

  async function fetchTasks(
    projectId: string,
    opts?: {
      search?: string;
      page?: number;
      pageSize?: number;
      sortBy?: SortBy;
      sortOrder?: SortOrder;
      status?: StatusFilter;
    },
  ) {
    loading.value = true;
    error.value = null;
    lastProjectId = projectId;
    lastSearch = opts?.search;
    if (opts?.sortBy) lastSortBy = opts.sortBy;
    if (opts?.sortOrder) lastSortOrder = opts.sortOrder;
    lastStatus = opts?.status;
    // reset, don't preserve — an omitted pageSize means "this view's
    // default," not "whatever the last view asked for." TaskBoard
    // requests pageSize:100; without this reset, TaskListView's own
    // fetches (which omit pageSize) silently inherited 100 and its
    // Pagination control (gated on total > pageSize) stopped appearing.
    pageSize.value = opts?.pageSize ?? DEFAULT_PAGE_SIZE;
    try {
      const res = await fetchTasksRequest(projectId, {
        search: opts?.search,
        page: opts?.page ?? 1,
        pageSize: pageSize.value,
        sortBy: lastSortBy,
        sortOrder: lastSortOrder,
        status: lastStatus,
      });
      tasks.value = res.tasks;
      total.value = res.total;
      page.value = res.page;
      pageSize.value = res.pageSize;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to load tasks";
      error.value = message;
      toast.error(message);
    } finally {
      loading.value = false;
      hasLoaded.value = true;
    }
  }

  // re-fetches the current project+page+search+sort+status — see the note
  // above `lastProjectId`.
  async function refetchCurrentPage() {
    const projectId = lastProjectId;
    if (!projectId) return;
    const opts = {
      search: lastSearch,
      pageSize: pageSize.value,
      sortBy: lastSortBy,
      sortOrder: lastSortOrder,
      status: lastStatus,
    };
    await fetchTasks(projectId, { ...opts, page: page.value });
    // see team.store.ts's identical clamp for why — deleting the last
    // task on a page past the first would otherwise leave that page empty
    // even though earlier pages still have data. Also keeps TaskBoard's
    // 100-row "everything" view from collapsing to 20 after a mutation,
    // since pageSize is now passed through explicitly above.
    const lastPage = Math.max(1, Math.ceil(total.value / pageSize.value));
    if (page.value > lastPage)
      await fetchTasks(projectId, { ...opts, page: lastPage });
  }

  async function fetchTaskById(id: string) {
    // navigating task A -> task B otherwise keeps A's title/status/
    // priority/assignees/comments/attachments on screen while B loads,
    // since the loading guard elsewhere is `loading && !currentTask`.
    if (currentTask.value?._id !== id) currentTask.value = null;
    loading.value = true;
    error.value = null;
    try {
      currentTask.value = await fetchTaskByIdRequest(id);
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to load task";
      error.value = message;
      toast.error(message);
    } finally {
      loading.value = false;
    }
  }

  async function createTask(projectId: string, input: CreateTaskInput) {
    error.value = null;
    try {
      const task = await createTaskRequest(projectId, input);
      await refetchCurrentPage();
      toast.success("Task created");
      return task;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to create task";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  // updates currentTask directly (cheap, always the full detail shape
  // already returned by every mutation endpoint) and best-effort refetches
  // the list in the background — see the note above `lastProjectId`.
  function syncCurrentTask(updated: TTaskResponse) {
    if (currentTask.value?._id === updated._id) currentTask.value = updated;
  }

  async function updateTask(id: string, input: UpdateTaskInput) {
    error.value = null;
    try {
      const updated = await updateTaskRequest(id, input);
      syncCurrentTask(updated);
      await refetchCurrentPage();
      toast.success("Task updated");
      return updated;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to update task";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  async function changeStatus(id: string, status: TTaskResponse["status"]) {
    error.value = null;
    try {
      const updated = await changeStatusRequest(id, status);
      syncCurrentTask(updated);
      await refetchCurrentPage();
      toast.success("Task status updated");
      return updated;
    } catch (err: any) {
      const message =
        err.response?.data?.error ?? "Failed to change task status";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  async function changeAssignees(id: string, assigneeIds: string[]) {
    error.value = null;
    try {
      const updated = await changeAssigneesRequest(id, assigneeIds);
      syncCurrentTask(updated);
      await refetchCurrentPage();
      toast.success("Task assignees updated");
      return updated;
    } catch (err: any) {
      const message =
        err.response?.data?.error ?? "Failed to change task assignees";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  async function deleteTask(id: string) {
    error.value = null;
    try {
      await deleteTaskRequest(id);
      if (currentTask.value?._id === id) currentTask.value = null;
      await refetchCurrentPage();
      toast.success("Task deleted");
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to delete task";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  // upload/delete removed from the user-facing app (out of scope for this
  // release) — downloadAttachment is all that remains, for whatever
  // attachments a task already has. The backend routes/service still
  // support upload/delete (tests/upload.test.ts stays green); nothing in
  // the UI calls them anymore.
  async function downloadAttachment(
    taskId: string,
    attachmentId: string,
    filename: string,
  ) {
    error.value = null;
    try {
      const blob = await downloadAttachmentRequest(taskId, attachmentId);
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(blobUrl);
    } catch (err: any) {
      const message =
        err.response?.data?.error ?? "Failed to download attachment";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  // called from authStore.logout() — see team.store.ts's reset().
  function reset() {
    tasks.value = [];
    total.value = 0;
    page.value = 1;
    pageSize.value = DEFAULT_PAGE_SIZE;
    currentTask.value = null;
    loading.value = false;
    error.value = null;
    hasLoaded.value = false;
  }

  return {
    tasks,
    total,
    page,
    pageSize,
    currentTask,
    loading,
    error,
    hasLoaded,
    fetchTasks,
    refetchCurrentPage,
    fetchTaskById,
    createTask,
    updateTask,
    changeStatus,
    changeAssignees,
    deleteTask,
    downloadAttachment,
    reset,
  };
});
