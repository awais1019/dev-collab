<script setup lang="ts">
import { onMounted } from "vue";
import { useRoute } from "vue-router";
import { useProjectStore } from "../stores/project.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { useTaskStore } from "../stores/task.store.js";
import TaskBoard from "../components/TaskBoard.vue";

const route = useRoute();
const projectStore = useProjectStore();
const teamStore = useTeamStore();
const taskStore = useTaskStore();

const projectId = route.params.id as string;

onMounted(async () => {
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

  await taskStore.fetchTasks(projectId);
});
</script>

<template>
  <div class="p-6 max-w-3xl mx-auto">
    <p v-if="projectStore.loading" class="text-gray-500">Loading project...</p>
    <p v-else-if="projectStore.error" class="text-red-500">
      {{ projectStore.error }}
    </p>

    <div v-else-if="projectStore.currentProject">
      <div class="flex justify-between items-start mb-2">
        <h1 class="text-xl font-semibold">
          {{ projectStore.currentProject.title }}
        </h1>
        <span
          v-if="projectStore.currentProject.status === 'archived'"
          class="text-xs text-gray-500 border rounded px-1.5 py-0.5"
        >
          archived
        </span>
      </div>

      <p
        v-if="projectStore.currentProject.description"
        class="text-gray-600 mb-6"
      >
        {{ projectStore.currentProject.description }}
      </p>

      <TaskBoard :project-id="projectId" />
    </div>
  </div>
</template>
