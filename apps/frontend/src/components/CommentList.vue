<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { useCommentStore } from "../stores/comment.store.js";
import ConfirmDialog from "./ConfirmDialog.vue";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Skeleton } from "./ui/skeleton";

const props = defineProps<{
  taskId: string;
}>();

const authStore = useAuthStore();
const teamStore = useTeamStore();
const commentStore = useCommentStore();

// this is what makes comments "fetch only on expand" — CommentList only
// exists in the DOM while its parent TaskCard is expanded (v-if, not
// v-show), so this onMounted only runs then, never on initial board load.
onMounted(() => {
  commentStore.fetchComments(props.taskId);
});

const comments = computed(
  () => commentStore.commentsByTask[props.taskId] ?? [],
);
const loading = computed(
  () => commentStore.loadingByTask[props.taskId] ?? false,
);
const hasMore = computed(() => !!commentStore.nextCursorByTask[props.taskId]);

function authorName(userId: string) {
  const member = teamStore.currentTeam?.members.find((m) => {
    const memberUserId = typeof m.user === "string" ? m.user : m.user._id;
    return memberUserId === userId;
  });
  if (!member) return "Unknown User";
  return typeof member.user === "string" ? "Unknown User" : member.user.name;
}

// UI-convenience only — hides the button the backend would reject anyway.
// Real enforcement is assertCanManageComment() in comment.service.ts
// (backend): comment author OR team admin, not re-derived here.
function canDelete(authorId: string) {
  return (
    authorId === authStore.user?.id ||
    teamStore.currentUserRoleInCurrentTeam === "admin"
  );
}

const pendingDeleteId = ref<string | null>(null);

function requestDelete(commentId: string) {
  pendingDeleteId.value = commentId;
}

async function confirmDelete() {
  const commentId = pendingDeleteId.value;
  pendingDeleteId.value = null;
  if (!commentId) return;
  try {
    await commentStore.deleteComment(props.taskId, commentId);
  } catch {
    // commentStore.errorByTask already set
  }
}

function loadMore() {
  commentStore.loadMoreComments(props.taskId);
}

// small vanilla relative-time formatter — no new dependency
function relativeTime(iso: string): string {
  const diffSec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const divisions: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "seconds"],
    [60, "minutes"],
    [24, "hours"],
    [7, "days"],
    [4.34524, "weeks"],
    [12, "months"],
    [Number.POSITIVE_INFINITY, "years"],
  ];
  let duration = diffSec;
  for (const [amount, unit] of divisions) {
    if (Math.abs(duration) < amount)
      return rtf.format(-Math.round(duration), unit);
    duration /= amount;
  }
  return rtf.format(-Math.round(duration), "years");
}
</script>

<template>
  <div class="space-y-2">
    <div v-if="loading && comments.length === 0" class="space-y-2">
      <div v-for="i in 2" :key="i" class="flex items-center gap-1.5">
        <Skeleton class="size-4 rounded-full shrink-0" />
        <Skeleton class="h-3 w-full max-w-[16rem]" />
      </div>
    </div>
    <p v-else-if="comments.length === 0" class="text-xs text-gray-500">
      No comments yet.
    </p>

    <ul v-else class="space-y-2">
      <li
        v-for="comment in comments"
        :key="comment._id"
        class="border rounded px-2 py-1.5"
      >
        <div class="flex justify-between items-start gap-2">
          <div class="flex items-center gap-1.5">
            <Avatar class="size-4">
              <AvatarFallback class="text-[8px]">
                {{ authorName(comment.author)[0] }}
              </AvatarFallback>
            </Avatar>
            <span class="text-xs font-medium">{{
              authorName(comment.author)
            }}</span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span class="text-xs text-gray-400 font-mono">{{
              relativeTime(comment.createdAt)
            }}</span>
            <button
              v-if="canDelete(comment.author)"
              class="text-destructive text-xs"
              @click="requestDelete(comment._id)"
            >
              Delete
            </button>
          </div>
        </div>
        <p class="text-xs text-gray-700 mt-1">{{ comment.body }}</p>
      </li>
    </ul>

    <button
      v-if="hasMore"
      class="text-xs text-primary"
      :disabled="loading"
      @click="loadMore"
    >
      {{ loading ? "Loading..." : "Load older comments" }}
    </button>

    <ConfirmDialog
      :open="!!pendingDeleteId"
      description="Delete this comment?"
      @update:open="(v) => !v && (pendingDeleteId = null)"
      @confirm="confirmDelete"
    />
  </div>
</template>
