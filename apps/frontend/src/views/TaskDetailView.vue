<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { parseDate, type DateValue } from "@internationalized/date";
import { updateTaskSchema, type TTaskResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import { useTaskStore } from "../stores/task.store.js";
import { useTaskPermissions } from "../lib/permissions.js";
import TaskFormModal from "../components/TaskFormModal.vue";
import TaskAssigneePopover from "../components/TaskAssigneePopover.vue";
import AttachmentList from "../components/AttachmentList.vue";
import CommentList from "../components/CommentList.vue";
import CommentForm from "../components/CommentForm.vue";
import ActivityFeed from "../components/ActivityFeed.vue";
import ConfirmDialog from "../components/ConfirmDialog.vue";
import PageHeader from "../components/PageHeader.vue";
import ErrorState from "../components/ErrorState.vue";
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

// see ProjectDetailView.vue's hasAttemptedLoad for why this exists.
const hasAttemptedLoad = ref(false);

async function load() {
  await taskStore.fetchTaskById(taskId);
  const task = taskStore.currentTask;
  if (!task) {
    hasAttemptedLoad.value = true;
    return;
  }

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
  hasAttemptedLoad.value = true;
}

onMounted(load);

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

// team-admin OR project-owner only (no assignee branch) — mirrors the
// backend's assertCanAdministerTask, which gates assignment and delete
// separately from canManage's broader edit rule. Assignment and delete
// were previously open to any team member / any assignee respectively,
// which let a plain member self-assign and then use that assignee status
// to pass canManage's own check.
const { canAdministerTasks } = useTaskPermissions();

// guards all three header editors below against rapid double-clicks (e.g.
// two quick status changes queuing two overlapping PATCH + refetch calls)
// — none of them had any in-flight indication before this.
const isMutatingHeader = ref(false);

// status has no path through the Edit modal (its own dedicated PATCH
// endpoint, open to any team member — not gated by canManage, matching the
// old TaskCard's inline status dropdown exactly).
async function handleStatusChange(status: TTaskResponse["status"]) {
  isMutatingHeader.value = true;
  try {
    await taskStore.changeStatus(taskId, status);
  } catch {
    // taskStore.error already set
  } finally {
    isMutatingHeader.value = false;
  }
}

// priority DOES go through updateTask/assertCanManageTask on the backend
// (unlike status/assignees) — gated by canManage, same as Edit/Delete.
const PRIORITY_OPTIONS = [1, 2, 3, 4, 5] as const;
async function handlePriorityChange(priority: number) {
  isMutatingHeader.value = true;
  try {
    await taskStore.updateTask(taskId, { priority });
  } catch {
    // taskStore.error already set
  } finally {
    isMutatingHeader.value = false;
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
  isMutatingHeader.value = true;
  try {
    await taskStore.updateTask(taskId, result.data);
    dueDatePopoverOpen.value = false;
  } catch {
    // taskStore.error already set
  } finally {
    isMutatingHeader.value = false;
  }
}

// read-only fallback for non-administering viewers — same name-resolution
// shape TaskAssigneePopover.vue's own assigneeNames computed uses.
const readOnlyAssigneeNames = computed(() => {
  const team = teamStore.currentTeam;
  const task = taskStore.currentTask;
  if (!team || !task) return [];
  return task.assignees.map((id) => {
    const member = team.members.find((m) => {
      const memberUserId = typeof m.user === "string" ? m.user : m.user._id;
      return memberUserId === id;
    });
    if (!member) return "Unknown User";
    return typeof member.user === "string" ? "Unknown User" : member.user.name;
  });
});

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
    <div
      v-if="(taskStore.loading && !taskStore.currentTask) || !hasAttemptedLoad"
      class="space-y-4"
    >
      <Skeleton class="h-8 w-72" />
      <Skeleton class="h-4 w-40" />
      <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Skeleton class="h-40 w-full lg:col-span-2" />
        <Skeleton class="h-40 w-full" />
      </div>
    </div>

    <ErrorState
      v-else-if="!taskStore.currentTask"
      :message="taskStore.error"
      @retry="load"
    />

    <template v-else>
      <PageHeader :title="taskStore.currentTask.title">
        <div
          v-if="canManage || canAdministerTasks"
          class="flex items-center gap-2"
        >
          <Button
            v-if="canManage"
            variant="outline"
            size="sm"
            @click="openEditModal"
          >
            Edit
          </Button>
          <Button
            v-if="canAdministerTasks"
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
            <Button variant="outline" size="xs" :disabled="isMutatingHeader">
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
            <Button variant="outline" size="xs" :disabled="isMutatingHeader">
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
            <Button variant="outline" size="xs" :disabled="isMutatingHeader">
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
          v-if="canAdministerTasks"
          :task-id="taskId"
          :assignees="taskStore.currentTask.assignees"
        />
        <span v-else class="text-xs text-muted-foreground">
          {{
            readOnlyAssigneeNames.length
              ? readOnlyAssigneeNames.join(", ")
              : "Unassigned"
          }}
        </span>

        <Button variant="ghost" size="xs" @click="showActivitySheet = true">
          <HistoryIcon class="size-3.5" />
          Activity
        </Button>
      </div>

      <!-- grid-cols-1 explicit below lg, not just bare `grid`: with no
      column-track defined, CSS Grid auto-sizes its single implicit column
      to CONTENT width rather than clamping to the container (grid items
      default to min-width:auto, same root cause as flex's min-w-0 gotcha,
      but grid needs an explicit track to clamp against in the first
      place). This was a genuine, confirmed overflow — the Comments card's
      header row rendered 344px wide inside a 288px-wide grid track on a
      320px viewport, clipping the "Add Comment" button text past the
      screen edge, invisible to a pure viewport-edge overflow scan since
      the grid ITEM was the thing escaping, not the page. -->
      <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div class="min-w-0 lg:col-span-2 space-y-6">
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
            <!-- flex-wrap + shrink-0: at 320px "Comments" + "Add Comment"
            didn't fit one row and the button's text was clipped past the
            card's right edge — same gap PageHeader.vue had, just in an
            ad-hoc header row that doesn't use that component. -->
            <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 class="text-sm font-semibold">Comments</h2>
              <Button
                variant="outline"
                size="sm"
                class="shrink-0"
                @click="showCommentDialog = true"
              >
                Add Comment
              </Button>
            </div>
            <CommentList :task-id="taskId" />
          </Card>
        </div>

        <div class="min-w-0 space-y-6">
          <Card class="p-4">
            <!-- upload/delete removed from the user-facing app (out of
            scope for this release) — read-only viewer + download only,
            for whatever attachments a task already has. -->
            <h2 class="text-sm font-semibold mb-3">Attachments</h2>
            <AttachmentList :task="taskStore.currentTask" />
          </Card>
        </div>
      </div>

      <Dialog v-model:open="showCommentDialog">
        <!-- Cancel button removed — DialogContent already renders its own
        close (X) button (showCloseButton defaults true), so a second
        dismissal control was redundant, and it previously sat as a
        separate full-width grid row below CommentForm's own submit
        button (misaligned vs. every sibling modal). -->
        <DialogContent class="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Add Comment</DialogTitle>
          </DialogHeader>
          <CommentForm :task-id="taskId" @saved="showCommentDialog = false" />
        </DialogContent>
      </Dialog>

      <Sheet v-model:open="showActivitySheet">
        <SheetContent class="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Activity</SheetTitle>
          </SheetHeader>
          <div class="px-4 overflow-y-auto overflow-x-hidden">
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
