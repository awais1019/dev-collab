import { ref } from "vue";
import { defineStore } from "pinia";
import { toast } from "vue-sonner";
import type { TCommentResponse } from "@dev-collab/shared";
import {
  fetchCommentsRequest,
  createCommentRequest,
  deleteCommentRequest,
} from "../services/comment.service.js";

// keyed by taskId — a user may have multiple TaskCards expanded at once,
// each with its own comment thread, cursor, loading, and error state.
export const useCommentStore = defineStore("comment", () => {
  const commentsByTask = ref<Record<string, TCommentResponse[]>>({});
  const nextCursorByTask = ref<Record<string, string | null>>({});
  const loadingByTask = ref<Record<string, boolean>>({});
  const errorByTask = ref<Record<string, string | null>>({});

  async function fetchComments(taskId: string) {
    loadingByTask.value[taskId] = true;
    errorByTask.value[taskId] = null;
    try {
      const { comments, nextCursor } = await fetchCommentsRequest(taskId);
      commentsByTask.value[taskId] = comments;
      nextCursorByTask.value[taskId] = nextCursor;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to load comments";
      errorByTask.value[taskId] = message;
      toast.error(message);
    } finally {
      loadingByTask.value[taskId] = false;
    }
  }

  async function loadMoreComments(taskId: string) {
    const cursor = nextCursorByTask.value[taskId];
    if (!cursor) return;

    loadingByTask.value[taskId] = true;
    errorByTask.value[taskId] = null;
    try {
      const { comments, nextCursor } = await fetchCommentsRequest(
        taskId,
        cursor,
      );
      commentsByTask.value[taskId] = [
        ...(commentsByTask.value[taskId] ?? []),
        ...comments,
      ];
      nextCursorByTask.value[taskId] = nextCursor;
    } catch (err: any) {
      const message =
        err.response?.data?.error ?? "Failed to load more comments";
      errorByTask.value[taskId] = message;
      toast.error(message);
    } finally {
      loadingByTask.value[taskId] = false;
    }
  }

  async function createComment(taskId: string, body: string) {
    errorByTask.value[taskId] = null;
    try {
      const comment = await createCommentRequest(taskId, { body });
      // list is oldest-first (matches the backend's createdAt-ascending cursor
      // order), so a new comment goes at the end
      commentsByTask.value[taskId] = [
        ...(commentsByTask.value[taskId] ?? []),
        comment,
      ];
      toast.success("Comment posted");
      return comment;
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to post comment";
      errorByTask.value[taskId] = message;
      toast.error(message);
      throw err;
    }
  }

  async function deleteComment(taskId: string, commentId: string) {
    errorByTask.value[taskId] = null;
    try {
      await deleteCommentRequest(commentId);
      commentsByTask.value[taskId] = (
        commentsByTask.value[taskId] ?? []
      ).filter((c) => c._id !== commentId);
      toast.success("Comment deleted");
    } catch (err: any) {
      const message = err.response?.data?.error ?? "Failed to delete comment";
      errorByTask.value[taskId] = message;
      toast.error(message);
      throw err;
    }
  }

  // called from authStore.logout() — see team.store.ts's reset(). Comments
  // from a previous session's tasks would otherwise stay cached under
  // those taskIds indefinitely (this store already never evicts keys).
  function reset() {
    commentsByTask.value = {};
    nextCursorByTask.value = {};
    loadingByTask.value = {};
    errorByTask.value = {};
  }

  return {
    commentsByTask,
    nextCursorByTask,
    loadingByTask,
    errorByTask,
    fetchComments,
    loadMoreComments,
    createComment,
    deleteComment,
    reset,
  };
});
