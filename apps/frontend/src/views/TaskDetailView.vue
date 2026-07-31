<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { parseDate, type DateValue } from "@internationalized/date";
import { updateTaskSchema, type TTaskResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import { useTaskStore } from "../stores/task.store.js";
import TaskFormModal from "../components/TaskFormModal.vue";
import TaskAssigneePopover from "../components/TaskAssigneePopover.vue";
import AttachmentList from "../components/AttachmentList.vue";
import AttachmentUploadForm from "../components/AttachmentUploadForm.vue";
import CommentList from "../components/CommentList.vue";
import CommentForm from "../components/CommentForm.vue";
import ActivityFeed from "../components/ActivityFeed.vue";
import ConfirmDialog from "../components/ConfirmDialog.vue";
import PageHeader from "../components/PageHeader.vue";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Skeleton } from "../components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "../components/ui/sheet";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../components/ui/popover";
import { Calendar } from "../components/ui/calendar";
import { CalendarIcon, HistoryIcon } from "@lucide/vue";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const teamStore = useTeamStore();
const projectStore = useProjectStore();
const taskStore = useTaskStore();

const taskId = route.params.id as string;

onMounted(async () => {
  await taskStore.fetchTaskById(taskId);
  const task = taskStore.currentTask;
  if (!task) return;

  // cascade-load project then team, same dependency chain
  // ProjectListView/ProjectDetailView already use — needed for canManage,
  // the assignee picker in TaskFormModal, and name resolution in
  // Attachments/Comments/Activity.
  if (
    !projectStore.currentProject ||
    projectStore.currentProject._id !== task.project
  ) {
    await projectStore.fetchProjectById(task.project);
  }
  const project = projectStore.currentProject;
  if (
    project &&
    (!teamStore.currentTeam || teamStore.currentTeam._id !== project.team)
  ) {
    await teamStore.fetchTeamById(project.team);
  }
});

const STATUS_OPTIONS: TTaskResponse["status"][] = [
  "todo",
  "in-progress",
  "done",
];
const STATUS_LABELS: Record<TTaskResponse["status"], string> = {
  todo: "Todo",
  "in-progress": "In Progress",
  done: "Done",
};
const STATUS_DOT_STYLE: Record<TTaskResponse["status"], string> = {
  todo: "var(--status-todo)",
  "in-progress": "var(--status-in-progress)",
  done: "var(--status-done)",
};

const shortTaskId = computed(() =>
  taskStore.currentTask
    ? `TASK-${taskStore.currentTask._id.slice(-4).toUpperCase()}`
    : "",
);

// UI-convenience only — hides actions the backend would reject anyway.
// Real enforcement is assertCanManageTask() in task.service.ts (backend):
// team-admin OR task-assignee OR project-owner, same OR check computed
// once here instead of duplicated across the old card/children.
const canManage = computed(() => {
  const task = taskStore.currentTask;
  if (!task) return false;
  return (
    teamStore.currentUserRoleInCurrentTeam === "admin" ||
    task.assignees.includes(authStore.user?.id ?? "") ||
    projectStore.currentProject?.owner === authStore.user?.id
  );
});

// status has no path through the Edit modal (its own dedicated PATCH
// endpoint, open to any team member — not gated by canManage, matching the
// old TaskCard's inline status dropdown exactly).
async function handleStatusChange(status: TTaskResponse["status"]) {
  try {
    await taskStore.changeStatus(taskId, status);
  } catch {
    // taskStore.error already set
  }
}

// priority DOES go through updateTask/assertCanManageTask on the backend
// (unlike status/assignees) — gated by canManage, same as Edit/Delete.
const PRIORITY_OPTIONS = [1, 2, 3, 4, 5] as const;
async function handlePriorityChange(priority: number) {
  try {
    await taskStore.updateTask(taskId, { priority });
  } catch {
    // taskStore.error already set
  }
}

// due date also goes through updateTask/assertCanManageTask — gated by
// canManage, same reasoning as priority above.
const dueDatePopoverOpen = ref(false);
const calendarValue = computed<DateValue | undefined>(() => {
  const iso = taskStore.currentTask?.dueDate;
  return iso ? parseDate(iso.slice(0, 10)) : undefined;
});
async function handleDueDateChange(value: DateValue | undefined) {
  if (!value) return;
  const result = updateTaskSchema.safeParse({ dueDate: value.toString() });
  if (!result.success) return;
  try {
    await taskStore.updateTask(taskId, result.data);
    dueDatePopoverOpen.value = false;
  } catch {
    // taskStore.error already set
  }
}

const showFormModal = ref(false);
function openEditModal() {
  showFormModal.value = true;
}
function closeModal() {
  showFormModal.value = false;
}

const showCommentDialog = ref(false);
const showActivitySheet = ref(false);

const deleteDialogOpen = ref(false);
async function confirmDeleteTask() {
  deleteDialogOpen.value = false;
  try {
    const projectId = taskStore.currentTask?.project;
    await taskStore.deleteTask(taskId);
    if (projectId) router.push(`/projects/${projectId}`);
  } catch {
    // taskStore.error already set
  }
}
</script>

<template>
  <div class="p-4 sm:p-6 max-w-8xl mx-auto">
    <div v-if="taskStore.loading && !taskStore.currentTask" class="space-y-4">
      <Skeleton class="h-8 w-72" />
      <Skeleton class="h-4 w-40" />
      <div class="grid gap-4 lg:grid-cols-3">
        <Skeleton class="h-40 w-full lg:col-span-2" />
        <Skeleton class="h-40 w-full" />
      </div>
    </div>

    <template v-else-if="taskStore.currentTask">
      <PageHeader :title="taskStore.currentTask.title">
        <div v-if="canManage" class="flex items-center gap-2">
          <Button variant="outline" size="sm" @click="openEditModal">
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            class="text-destructive"
            @click="deleteDialogOpen = true"
          >
            Delete
          </Button>
        </div>
      </PageHeader>

      <div class="flex flex-wrap items-center gap-2 mb-6">
        <span class="font-mono text-xs text-muted-foreground">{{
          shortTaskId
        }}</span>

        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <Button variant="outline" size="xs">
              <span
                class="size-2 rounded-full shrink-0"
                :style="{
                  backgroundColor:
                    STATUS_DOT_STYLE[taskStore.currentTask.status],
                }"
              />
              {{ STATUS_LABELS[taskStore.currentTask.status] }}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuRadioGroup
              :model-value="taskStore.currentTask.status"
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

        <DropdownMenu v-if="canManage">
          <DropdownMenuTrigger as-child>
            <Button variant="outline" size="xs">
              P{{ taskStore.currentTask.priority }}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuRadioGroup
              :model-value="String(taskStore.currentTask.priority)"
              @update:model-value="(v) => handlePriorityChange(Number(v))"
            >
              <DropdownMenuRadioItem
                v-for="p in PRIORITY_OPTIONS"
                :key="p"
                :value="String(p)"
              >
                P{{ p }}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <Badge v-else variant="outline">
          P{{ taskStore.currentTask.priority }}
        </Badge>

        <Popover v-if="canManage" v-model:open="dueDatePopoverOpen">
          <PopoverTrigger as-child>
            <Button variant="outline" size="xs">
              <CalendarIcon class="size-3.5" />
              {{
                taskStore.currentTask.dueDate
                  ? new Date(taskStore.currentTask.dueDate).toLocaleDateString()
                  : "Set due date"
              }}
            </Button>
          </PopoverTrigger>
          <PopoverContent class="w-auto p-0" align="start">
            <Calendar
              :model-value="calendarValue"
              @update:model-value="handleDueDateChange"
            />
          </PopoverContent>
        </Popover>
        <span
          v-else-if="taskStore.currentTask.dueDate"
          class="text-xs text-muted-foreground"
        >
          Due {{ new Date(taskStore.currentTask.dueDate).toLocaleDateString() }}
        </span>

        <TaskAssigneePopover
          :task-id="taskId"
          :assignees="taskStore.currentTask.assignees"
        />

        <Button variant="ghost" size="xs" @click="showActivitySheet = true">
          <HistoryIcon class="size-3.5" />
          Activity
        </Button>
      </div>

      <div class="grid gap-6 lg:grid-cols-3">
        <div class="lg:col-span-2 space-y-6">
          <Card class="p-4">
            <h2 class="text-sm font-semibold mb-2">Description</h2>
            <p
              v-if="taskStore.currentTask.description"
              class="text-sm whitespace-pre-wrap"
            >
              {{ taskStore.currentTask.description }}
            </p>
            <p v-else class="text-sm text-muted-foreground">
              No description has been added yet.
            </p>
          </Card>

          <Card class="p-4">
            <div class="flex items-center justify-between mb-3">
              <h2 class="text-sm font-semibold">Comments</h2>
              <Button
                variant="outline"
                size="sm"
                @click="showCommentDialog = true"
              >
                Add Comment
              </Button>
            </div>
            <CommentList :task-id="taskId" />
          </Card>
        </div>

        <div class="space-y-6">
          <Card class="p-4">
            <div class="flex items-center justify-between mb-3">
              <h2 class="text-sm font-semibold">Attachments</h2>
              <AttachmentUploadForm :task-id="taskId" />
            </div>
            <AttachmentList
              :task="taskStore.currentTask"
              :can-manage="canManage"
            />
          </Card>
        </div>
      </div>

      <Dialog v-model:open="showCommentDialog">
        <DialogContent class="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Add Comment</DialogTitle>
          </DialogHeader>
          <CommentForm :task-id="taskId" @saved="showCommentDialog = false" />
          <Button variant="outline" @click="showCommentDialog = false">
            Cancel
          </Button>
        </DialogContent>
      </Dialog>

      <Sheet v-model:open="showActivitySheet">
        <SheetContent class="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Activity</SheetTitle>
          </SheetHeader>
          <div class="px-4 overflow-y-auto">
            <ActivityFeed :task-id="taskId" />
          </div>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        v-model:open="deleteDialogOpen"
        description="Delete this task? This cannot be undone."
        @confirm="confirmDeleteTask"
      />

      <TaskFormModal
        v-if="showFormModal"
        :project-id="taskStore.currentTask.project"
        :task="taskStore.currentTask"
        @close="closeModal"
        @saved="closeModal"
      />
    </template>
  </div>
</template>
