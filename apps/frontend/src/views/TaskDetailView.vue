<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { TTaskResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { useProjectStore } from "../stores/project.store.js";
import { useTaskStore } from "../stores/task.store.js";
import TaskFormModal from "../components/TaskFormModal.vue";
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

function assigneeNames() {
  const task = taskStore.currentTask;
  if (!task) return [];
  return task.assignees.map((id) => {
    const member = teamStore.currentTeam?.members.find((m) => {
      const memberUserId = typeof m.user === "string" ? m.user : m.user._id;
      return memberUserId === id;
    });
    if (!member) return "Unknown User";
    return typeof member.user === "string" ? "Unknown User" : member.user.name;
  });
}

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

const showFormModal = ref(false);
function openEditModal() {
  showFormModal.value = true;
}
function closeModal() {
  showFormModal.value = false;
}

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

        <Badge variant="outline">P{{ taskStore.currentTask.priority }}</Badge>

        <span
          v-if="taskStore.currentTask.dueDate"
          class="text-xs text-muted-foreground"
        >
          Due {{ new Date(taskStore.currentTask.dueDate).toLocaleDateString() }}
        </span>

        <span
          v-if="assigneeNames().length"
          class="text-xs text-muted-foreground"
        >
          Assigned to {{ assigneeNames().join(", ") }}
        </span>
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
            <p v-else class="text-sm text-muted-foreground">No description.</p>
          </Card>

          <Card class="p-4">
            <div class="flex items-center justify-between mb-3">
              <h2 class="text-sm font-semibold">Comments</h2>
            </div>
            <CommentList :task-id="taskId" />
            <div class="mt-4 pt-4 border-t">
              <CommentForm :task-id="taskId" />
            </div>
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

          <Card class="p-4">
            <h2 class="text-sm font-semibold mb-3">Activity</h2>
            <ActivityFeed :task-id="taskId" />
          </Card>
        </div>
      </div>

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
