<script setup lang="ts">
import { computed, ref } from "vue";
import type { TTaskResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import { useTaskStore } from "../stores/task.store.js";
import CommentList from "./CommentList.vue";
import CommentForm from "./CommentForm.vue";
import AttachmentList from "./AttachmentList.vue";
import AttachmentUploadForm from "./AttachmentUploadForm.vue";
import ActivityFeed from "./ActivityFeed.vue";
import ConfirmDialog from "./ConfirmDialog.vue";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Avatar, AvatarFallback } from "./ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

const props = defineProps<{
  task: TTaskResponse;
}>();

const emit = defineEmits<{
  edit: [task: TTaskResponse];
}>();

const authStore = useAuthStore();
const teamStore = useTeamStore();
const projectStore = useProjectStore();
const taskStore = useTaskStore();

const STATUS_OPTIONS: TTaskResponse["status"][] = [
  "todo",
  "in-progress",
  "done",
];
// prettified for display only — the underlying status value stays the raw
// hyphenated slug used everywhere else (API, store, ActivityFeed's own copy
// of this same mapping).
const STATUS_LABELS: Record<TTaskResponse["status"], string> = {
  todo: "Todo",
  "in-progress": "In Progress",
  done: "Done",
};
// short mono codes for the status trigger itself — the signature monospace
// treatment (task IDs, timestamps, status codes), everywhere else stays
// restrained per the design brief.
const STATUS_CODES: Record<TTaskResponse["status"], string> = {
  todo: "TODO",
  "in-progress": "IN-PROG",
  done: "DONE",
};
// maps to the --status-* CSS custom properties defined in style.css
const STATUS_DOT_STYLE: Record<TTaskResponse["status"], string> = {
  todo: "var(--status-todo)",
  "in-progress": "var(--status-in-progress)",
  done: "var(--status-done)",
};

// cosmetic short id derived from the existing Mongo _id — NOT a real
// sequential counter (that would need a backend schema change, out of
// scope for a presentation-only pass), just the dev-tool-authentic visual.
const shortTaskId = computed(
  () => `TASK-${props.task._id.slice(-4).toUpperCase()}`,
);

// TaskCard had no expand/detail state before comments — this is that pattern.
// CommentList/CommentForm only mount while expanded (v-if below), which is
// what keeps comments from being fetched for every task on initial board load.
const isExpanded = ref(false);
function toggleExpanded() {
  isExpanded.value = !isExpanded.value;
}

// UI-convenience only — hides buttons the backend would reject anyway.
// Real enforcement is assertCanManageTask() in task.service.ts (backend):
// team-admin OR task-assignee OR project-owner, same OR check, not re-derived here.
const canManage = computed(
  () =>
    teamStore.currentUserRoleInCurrentTeam === "admin" ||
    props.task.assignees.includes(authStore.user?.id ?? "") ||
    projectStore.currentProject?.owner === authStore.user?.id,
);

function assigneeName(userId: string) {
  const member = teamStore.currentTeam?.members.find((m) => {
    const memberUserId = typeof m.user === "string" ? m.user : m.user._id;
    return memberUserId === userId;
  });
  if (!member) return "Unknown User";
  return typeof member.user === "string" ? "Unknown User" : member.user.name;
}

function handleEdit() {
  emit("edit", props.task);
}

const deleteDialogOpen = ref(false);

async function confirmDeleteTask() {
  deleteDialogOpen.value = false;
  try {
    await taskStore.deleteTask(props.task._id);
  } catch {
    // taskStore.error already set
  }
}

async function handleStatusChange(status: TTaskResponse["status"]) {
  try {
    await taskStore.changeStatus(props.task._id, status);
  } catch {
    // taskStore.error already set
  }
}
</script>

<template>
  <Card class="p-3 gap-2">
    <div class="flex justify-between items-start gap-2">
      <div class="min-w-0">
        <h4 class="font-medium text-sm truncate">{{ task.title }}</h4>
        <span class="font-mono text-[10px] text-muted-foreground">{{
          shortTaskId
        }}</span>
      </div>
      <span class="text-xs text-gray-500 border rounded px-1.5 py-0.5 shrink-0">
        P{{ task.priority }}
      </span>
    </div>

    <p v-if="task.description" class="text-xs text-gray-500">
      {{ task.description }}
    </p>

    <div v-if="task.assignees.length" class="flex flex-wrap items-center gap-2">
      <div
        v-for="id in task.assignees"
        :key="id"
        class="flex items-center gap-1"
      >
        <Avatar class="size-4">
          <AvatarFallback class="text-[8px]">
            {{ assigneeName(id)[0] }}
          </AvatarFallback>
        </Avatar>
        <span class="text-xs text-gray-600">{{ assigneeName(id) }}</span>
      </div>
    </div>

    <div class="flex justify-between items-center pt-1">
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button variant="outline" size="xs">
            <span
              class="size-2 rounded-full shrink-0"
              :style="{ backgroundColor: STATUS_DOT_STYLE[task.status] }"
            />
            <span class="font-mono">{{ STATUS_CODES[task.status] }}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup
            :model-value="task.status"
            @update:model-value="
              (v) => handleStatusChange(v as TTaskResponse['status'])
            "
          >
            <DropdownMenuRadioItem
              v-for="status in STATUS_OPTIONS"
              :key="status"
              :value="status"
            >
              <span
                class="size-2 rounded-full shrink-0"
                :style="{ backgroundColor: STATUS_DOT_STYLE[status] }"
              />
              {{ STATUS_LABELS[status] }}
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <div v-if="canManage" class="flex gap-2">
        <button class="text-primary text-xs" @click="handleEdit">Edit</button>
        <button
          class="text-destructive text-xs"
          @click="deleteDialogOpen = true"
        >
          Delete
        </button>
      </div>
    </div>

    <button class="text-xs text-muted-foreground pt-1" @click="toggleExpanded">
      {{ isExpanded ? "▾" : "▸" }} Details
    </button>

    <div v-if="isExpanded" class="space-y-3 pt-1 border-t">
      <div>
        <h5 class="text-xs font-semibold text-gray-600 mb-1">Attachments</h5>
        <AttachmentList :task="task" :can-manage="canManage" />
        <AttachmentUploadForm :task-id="task._id" class="mt-1.5" />
      </div>

      <div>
        <h5 class="text-xs font-semibold text-gray-600 mb-1">Comments</h5>
        <CommentList :task-id="task._id" />
        <CommentForm :task-id="task._id" />
      </div>

      <div>
        <h5 class="text-xs font-semibold text-gray-600 mb-1">Activity</h5>
        <ActivityFeed :task-id="task._id" />
      </div>
    </div>

    <ConfirmDialog
      v-model:open="deleteDialogOpen"
      description="Delete this task? This cannot be undone."
      @confirm="confirmDeleteTask"
    />
  </Card>
</template>
