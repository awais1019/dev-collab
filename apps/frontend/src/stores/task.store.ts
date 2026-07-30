import { ref } from "vue";
import { defineStore } from "pinia";
import { toast } from "vue-sonner";
import type {
  TTaskResponse,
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

export const useTaskStore = defineStore("task", () => {
  const tasks = ref<TTaskResponse[]>([]);
  const currentTask = ref<TTaskResponse | null>(null);
  // kept in state for a future server-side status filter (e.g. a column-scoped
  // refetch); the board itself fetches everything and groups client-side, so
  // this isn't set/read by TaskBoard today.
  const statusFilter = ref<TTaskResponse["status"] | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

  async function fetchTasks(projectId: string) {
    loading.value = true;
    error.value = null;
    try {
      tasks.value = await fetchTasksRequest(
        projectId,
        statusFilter.value ?? undefined,
      );
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to load tasks";
      error.value = message;
      toast.error(message);
    } finally {
      loading.value = false;
    }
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
      tasks.value.push(task);
      toast.success("Task created");
      return task;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to create task";
      error.value = message;
      toast.error(message);
      throw err;
    }
  }

  function replaceInState(updated: TTaskResponse) {
    const index = tasks.value.findIndex((t) => t._id === updated._id);
    if (index !== -1) tasks.value[index] = updated;
    if (currentTask.value?._id === updated._id) currentTask.value = updated;
  }

  async function updateTask(id: string, input: UpdateTaskInput) {
    error.value = null;
    try {
      const updated = await updateTaskRequest(id, input);
      replaceInState(updated);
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
      replaceInState(updated);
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
      replaceInState(updated);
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
      tasks.value = tasks.value.filter((t) => t._id !== id);
      if (currentTask.value?._id === id) currentTask.value = null;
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
      replaceInState(updated);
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
      replaceInState(updated);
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
    currentTask,
    statusFilter,
    loading,
    error,
    fetchTasks,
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
