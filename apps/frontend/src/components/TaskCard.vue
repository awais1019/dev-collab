<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import type { TTaskListItemResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import { useTaskStore } from "../stores/task.store.js";
import { useTaskPermissions } from "../lib/permissions.js";
import ConfirmDialog from "./ConfirmDialog.vue";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { Avatar, AvatarFallback } from "./ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import {
  PaperclipIcon,
  MessageSquareIcon,
  CalendarIcon,
  MoreVerticalIcon,
} from "@lucide/vue";

const props = defineProps<{
  task: TTaskListItemResponse;
}>();

const emit = defineEmits<{
  edit: [task: TTaskListItemResponse];
}>();

const router = useRouter();
const authStore = useAuthStore();
const teamStore = useTeamStore();
const projectStore = useProjectStore();
const taskStore = useTaskStore();

// prettified for display — the underlying status value stays the raw
// hyphenated slug used everywhere else (API, store).
const STATUS_LABELS: Record<TTaskListItemResponse["status"], string> = {
  todo: "Todo",
  "in-progress": "In Progress",
  done: "Done",
};
// maps to the --status-* CSS custom properties defined in style.css
const STATUS_DOT_STYLE: Record<TTaskListItemResponse["status"], string> = {
  todo: "var(--status-todo)",
  "in-progress": "var(--status-in-progress)",
  done: "var(--status-done)",
};

// cosmetic short id derived from the existing Mongo _id — not a real
// sequential counter, just the dev-tool-authentic visual.
const shortTaskId = computed(
  () => `TASK-${props.task._id.slice(-4).toUpperCase()}`,
);

// UI-convenience only — hides menu items the backend would reject anyway.
// Real enforcement is assertCanManageTask() in task.service.ts (backend):
// team-admin OR task-assignee OR project-owner, same OR check, not
// re-derived here.
const canManage = computed(
  () =>
    teamStore.currentUserRoleInCurrentTeam === "admin" ||
    props.task.assignees.includes(authStore.user?.id ?? "") ||
    projectStore.currentProject?.owner === authStore.user?.id,
);

// team-admin OR project-owner only — gates Delete specifically, mirroring
// the backend's assertCanAdministerTask (task.service.ts), which is
// stricter than assertCanManageTask's assignee-inclusive OR that Edit
// still uses via canManage above.
const { canAdministerTasks } = useTaskPermissions();

function assigneeNames() {
  return props.task.assignees.map((id) => {
    const member = teamStore.currentTeam?.members.find((m) => {
      const memberUserId = typeof m.user === "string" ? m.user : m.user._id;
      return memberUserId === id;
    });
    if (!member) return "Unknown User";
    return typeof member.user === "string" ? "Unknown User" : member.user.name;
  });
}

function openDetail() {
  router.push(`/tasks/${props.task._id}`);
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
</script>

<template>
  <Card
    class="p-3 gap-2 cursor-pointer hover:shadow-md transition-shadow"
    @click="openDetail"
  >
    <div class="flex justify-between items-start gap-2">
      <div class="min-w-0">
        <h4 class="font-medium text-sm truncate">{{ task.title }}</h4>
        <span class="font-mono text-[10px] text-muted-foreground">{{
          shortTaskId
        }}</span>
      </div>
      <div class="flex items-center gap-1 shrink-0">
        <Badge variant="outline" class="text-xs">P{{ task.priority }}</Badge>
        <DropdownMenu v-if="canManage || canAdministerTasks">
          <DropdownMenuTrigger as-child>
            <button
              class="rounded-md p-1 text-muted-foreground hover:bg-accent"
              aria-label="Task actions"
              @click.stop
            >
              <MoreVerticalIcon class="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" @click.stop>
            <DropdownMenuItem v-if="canManage" @click="handleEdit"
              >Edit</DropdownMenuItem
            >
            <DropdownMenuItem
              v-if="canAdministerTasks"
              variant="destructive"
              @click="deleteDialogOpen = true"
            >
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>

    <div
      v-if="task.assignees.length"
      class="flex flex-wrap items-center gap-1.5"
    >
      <div
        v-for="name in assigneeNames()"
        :key="name"
        class="flex max-w-28 items-center gap-1"
      >
        <Avatar class="size-4 shrink-0">
          <AvatarFallback class="text-[8px]">{{ name[0] }}</AvatarFallback>
        </Avatar>
        <span class="min-w-0 truncate text-xs text-muted-foreground">{{
          name
        }}</span>
      </div>
    </div>

    <div class="flex items-center justify-between pt-1">
      <Badge variant="outline" class="text-xs">
        <span
          class="size-2 rounded-full shrink-0"
          :style="{ backgroundColor: STATUS_DOT_STYLE[task.status] }"
        />
        {{ STATUS_LABELS[task.status] }}
      </Badge>

      <div class="flex items-center gap-2.5 text-xs text-muted-foreground">
        <span
          v-if="task.dueDate"
          class="flex items-center gap-1 font-mono text-[10px]"
        >
          <CalendarIcon class="size-3" />
          {{ new Date(task.dueDate).toLocaleDateString() }}
        </span>
        <span class="flex items-center gap-1">
          <PaperclipIcon class="size-3" />
          {{ task.attachmentCount }}
        </span>
        <span class="flex items-center gap-1">
          <MessageSquareIcon class="size-3" />
          {{ task.commentCount }}
        </span>
      </div>
    </div>

    <ConfirmDialog
      v-model:open="deleteDialogOpen"
      description="Delete this task? This cannot be undone."
      @confirm="confirmDeleteTask"
    />
  </Card>
</template>
