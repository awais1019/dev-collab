<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useRoute } from "vue-router";
import type { TTaskListItemResponse } from "@dev-collab/shared";
import { useProjectStore } from "../stores/project.store.js";
import { useTeamStore } from "../stores/team.store.js";
import TaskBoard from "../components/TaskBoard.vue";
import TaskListView from "../components/TaskListView.vue";
import TaskFormModal from "../components/TaskFormModal.vue";
import ViewToggle from "../components/ViewToggle.vue";
import { Skeleton } from "../components/ui/skeleton";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import PageHeader from "../components/PageHeader.vue";
import ErrorState from "../components/ErrorState.vue";

const route = useRoute();
const projectStore = useProjectStore();
const teamStore = useTeamStore();

const projectId = route.params.id as string;

// projectStore.loading starts false and onMounted only runs after the
// first render, so gating the skeleton on loading alone briefly renders
// neither branch (a blank page) before this flips true. Also what lets the
// v-else ErrorState below distinguish "haven't fetched yet" from "fetch
// failed" — without it, error being null on that very first tick isn't a
// reliable signal either way.
const hasAttemptedLoad = ref(false);

async function load() {
  await projectStore.fetchProjectById(projectId);

  // load the parent team on direct navigation/refresh — TaskCard's
  // permission check and TaskFormModal's assignee picker both need
  // teamStore.currentTeam.members, same auto-load decision as ProjectListView.
  const project = projectStore.currentProject;
  if (
    project &&
    (!teamStore.currentTeam || teamStore.currentTeam._id !== project.team)
  ) {
    await teamStore.fetchTeamById(project.team);
  }

  // task fetching itself now lives in TaskBoard/TaskListView, not here —
  // each owns its own fetch (Board wants "everything," List wants its own
  // paginated/filtered page), so a single parent-owned fetch can't serve
  // both correctly. See task.store.ts's lastProjectId note.
  hasAttemptedLoad.value = true;
}

onMounted(load);

// grid = Kanban board (the existing default), list = the new table view —
// same ViewToggle already built for Teams/Projects, reused as-is.
const viewMode = ref<"list" | "grid">("grid");

// hoisted up from TaskBoard so ONE modal instance serves both view modes —
// mirrors ProjectListView.vue owning one ProjectFormModal for its own grid
// and table modes.
const showFormModal = ref(false);
const editingTask = ref<TTaskListItemResponse | null>(null);

function openCreateModal() {
  editingTask.value = null;
  showFormModal.value = true;
}

function openEditModal(task: TTaskListItemResponse) {
  editingTask.value = task;
  showFormModal.value = true;
}

function closeModal() {
  showFormModal.value = false;
  editingTask.value = null;
}
</script>

<template>
  <div class="p-4 sm:p-6 max-w-8xl mx-auto">
    <div v-if="projectStore.loading || !hasAttemptedLoad" class="space-y-3">
      <Skeleton class="h-6 w-48" />
      <Skeleton class="h-4 w-full max-w-md" />
      <Skeleton class="h-4 w-2/3 max-w-md" />
    </div>

    <ErrorState
      v-else-if="!projectStore.currentProject"
      :message="projectStore.error"
      @retry="load"
    />

    <div v-else>
      <PageHeader :title="projectStore.currentProject.title">
        <Badge
          v-if="projectStore.currentProject.status === 'archived'"
          variant="secondary"
        >
          Archived
        </Badge>
      </PageHeader>

      <p
        v-if="projectStore.currentProject.description"
        class="text-muted-foreground mb-6"
      >
        {{ projectStore.currentProject.description }}
      </p>

      <div class="flex flex-wrap items-center justify-between gap-4 mb-4">
        <h2 class="text-lg font-semibold">Tasks</h2>
        <div class="flex shrink-0 items-center gap-3">
          <ViewToggle v-model="viewMode" />
          <Button size="sm" @click="openCreateModal">+ New Task</Button>
        </div>
      </div>

      <TaskBoard
        v-if="viewMode === 'grid'"
        :project-id="projectId"
        @edit="openEditModal"
      />
      <TaskListView v-else :project-id="projectId" @edit="openEditModal" />

      <TaskFormModal
        v-if="showFormModal"
        :project-id="projectId"
        :task="editingTask"
        @close="closeModal"
        @saved="closeModal"
      />
    </div>
  </div>
</template>
