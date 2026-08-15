<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { useCommentStore } from "../stores/comment.store.js";
import ConfirmDialog from "./ConfirmDialog.vue";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { MoreVerticalIcon } from "@lucide/vue";
import FeedSkeleton from "./skeletons/FeedSkeleton.vue";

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

// see TeamMemberList.vue's removeDialogOpen for why this is a separate ref
// from pendingDeleteId rather than `:open="!!pendingDeleteId"` — that
// pattern silently drops the confirm action (reka's own close handler
// fires before this component's, wiping the id first). Same bug, same fix.
const deleteDialogOpen = ref(false);
const pendingDeleteId = ref<string | null>(null);

function requestDelete(commentId: string) {
  pendingDeleteId.value = commentId;
  deleteDialogOpen.value = true;
}

async function confirmDelete() {
  deleteDialogOpen.value = false;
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
    <FeedSkeleton v-if="loading && comments.length === 0" :count="2" />
    <p v-else-if="comments.length === 0" class="text-sm text-muted-foreground">
      No comments yet.
    </p>

    <ul v-else class="space-y-2">
      <li
        v-for="comment in comments"
        :key="comment._id"
        class="rounded-lg border p-3"
      >
        <div class="flex justify-between items-start gap-2">
          <!-- min-w-0 was missing here while the timestamp/menu sibling
          already had shrink-0 — a long author name had nowhere to give,
          pushing the whole card wider than its container. -->
          <div class="flex min-w-0 items-center gap-2">
            <Avatar class="size-6 shrink-0">
              <AvatarFallback class="text-xs">
                {{ authorName(comment.author)[0] }}
              </AvatarFallback>
            </Avatar>
            <span class="min-w-0 truncate text-sm font-medium">{{
              authorName(comment.author)
            }}</span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span class="text-xs text-muted-foreground font-mono">{{
              relativeTime(comment.createdAt)
            }}</span>
            <DropdownMenu v-if="canDelete(comment.author)">
              <DropdownMenuTrigger as-child>
                <button
                  class="rounded-md p-1 text-muted-foreground hover:bg-accent"
                  aria-label="Comment actions"
                >
                  <MoreVerticalIcon class="size-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  variant="destructive"
                  @click="requestDelete(comment._id)"
                >
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <!-- break-words: an unbroken token (a long URL, common in comments)
        has no natural wrap point otherwise and would overflow the card. -->
        <p class="text-sm mt-2 break-words">{{ comment.body }}</p>
      </li>
    </ul>

    <Button
      v-if="hasMore"
      variant="link"
      size="sm"
      class="h-auto p-0"
      :disabled="loading"
      @click="loadMore"
    >
      {{ loading ? "Loading..." : "Load newer comments" }}
    </Button>

    <ConfirmDialog
      v-model:open="deleteDialogOpen"
      description="Delete this comment?"
      @confirm="confirmDelete"
    />
  </div>
</template>
