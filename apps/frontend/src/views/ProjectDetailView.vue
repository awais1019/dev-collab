<script setup lang="ts">
import { onMounted } from "vue";
import { useRoute } from "vue-router";
import { useProjectStore } from "../stores/project.store.js";

const route = useRoute();
const projectStore = useProjectStore();

const projectId = route.params.id as string;

onMounted(() => {
  projectStore.fetchProjectById(projectId);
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

      <!--
        TASK BOARD PLACEHOLDER
        The Task list/kanban board for this project mounts here (Day 8+, see
        docs/ROADMAP.md). Tasks need a 3-hop permission middleware
        (Task→Project→Team) on the backend, same shape as requireProjectTeamRole,
        not built yet — this view intentionally stops at project details for now.
      -->
      <div
        class="border border-dashed rounded-lg p-6 text-center text-sm text-gray-400"
      >
        Task board coming soon
      </div>
    </div>
  </div>
</template>
