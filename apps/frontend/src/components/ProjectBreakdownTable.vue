<script setup lang="ts">
import type { TAnalyticsResponse } from "@dev-collab/shared";

defineProps<{
  projects: TAnalyticsResponse["projectBreakdown"];
}>();

function completionPercent(taskCount: number, completedCount: number): string {
  if (taskCount === 0) return "0%";
  return `${Math.round((completedCount / taskCount) * 100)}%`;
}
</script>

<template>
  <table class="w-full text-sm border-collapse">
    <thead>
      <tr class="text-left text-gray-500 border-b">
        <th class="py-1.5 pr-2 font-medium">Project</th>
        <th class="py-1.5 pr-2 font-medium">Tasks</th>
        <th class="py-1.5 pr-2 font-medium">Completed</th>
        <th class="py-1.5 font-medium">% Complete</th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="project in projects"
        :key="project.projectId"
        class="border-b last:border-0"
      >
        <td class="py-1.5 pr-2">{{ project.projectTitle }}</td>
        <td class="py-1.5 pr-2">{{ project.taskCount }}</td>
        <td class="py-1.5 pr-2">{{ project.completedCount }}</td>
        <td class="py-1.5">
          {{ completionPercent(project.taskCount, project.completedCount) }}
        </td>
      </tr>
      <tr v-if="projects.length === 0">
        <td colspan="4" class="py-3 text-center text-gray-500">
          No projects yet.
        </td>
      </tr>
    </tbody>
  </table>
</template>
