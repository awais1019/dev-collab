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
  uploadAttachmentRequest,
  deleteAttachmentRequest,
  downloadAttachmentRequest,
} from "../services/task.service.js";

type SortBy = "title" | "priority" | "dueDate" | "createdAt";
type SortOrder = "asc" | "desc";
type StatusFilter = "todo" | "in-progress" | "done";

export const useTaskStore = defineStore("task", () => {
  // list-item shape — feeds BOTH TaskBoard (Kanban) and TaskListView
  // (table). currentTask stays the full TTaskResponse detail shape (used by
  // TaskDetailView) — the two are intentionally different types, mirroring
  // the split between TTaskResponse and TTaskListItemResponse.
  const tasks = ref<TTaskListItemResponse[]>([]);
  const total = ref(0);
  const page = ref(1);
  const pageSize = ref(20);
  const currentTask = ref<TTaskResponse | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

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
    if (opts?.pageSize) pageSize.value = opts.pageSize;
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
    }
  }

  // re-fetches the current project+page+search+sort+status — see the note
  // above `lastProjectId`.
  function refetchCurrentPage() {
    if (!lastProjectId) return Promise.resolve();
    return fetchTasks(lastProjectId, {
      search: lastSearch,
      page: page.value,
      sortBy: lastSortBy,
      sortOrder: lastSortOrder,
      status: lastStatus,
    });
  }

  async function fetchTaskById(id: string) {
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

  async function uploadAttachment(taskId: string, file: File) {
    error.value = null;
    try {
      const updated = await uploadAttachmentRequest(taskId, file);
      syncCurrentTask(updated);
      await refetchCurrentPage();
      toast.success("Attachment uploaded");
      return updated;
    } catch (err: any) {
      const message =
        err.response?.data?.error ?? "Failed to upload attachment";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  async function deleteAttachment(taskId: string, attachmentId: string) {
    error.value = null;
    try {
      const updated = await deleteAttachmentRequest(taskId, attachmentId);
      syncCurrentTask(updated);
      await refetchCurrentPage();
      toast.success("Attachment deleted");
      return updated;
    } catch (err: any) {
      const message =
        err.response?.data?.error ?? "Failed to delete attachment";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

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

  return {
    tasks,
    total,
    page,
    pageSize,
    currentTask,
    loading,
    error,
    fetchTasks,
    refetchCurrentPage,
    fetchTaskById,
    createTask,
    updateTask,
    changeStatus,
    changeAssignees,
    deleteTask,
    uploadAttachment,
    deleteAttachment,
    downloadAttachment,
  };
});
