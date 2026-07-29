<script setup lang="ts">
import { ref, onMounted } from "vue";
import type { TAdminStatsResponse } from "@dev-collab/shared";
import { fetchAdminStatsRequest } from "../services/admin.service.js";

// platform-wide, single-consumer, read-only — local state, same call as
// AnalyticsView.vue (one mounted instance at a time, no need for a store).
const stats = ref<TAdminStatsResponse | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);

onMounted(async () => {
  loading.value = true;
  error.value = null;
  try {
    stats.value = await fetchAdminStatsRequest();
  } catch (err: any) {
    error.value = err.response?.data?.error ?? "Failed to load stats";
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="p-6 max-w-3xl mx-auto space-y-6">
    <h1 class="text-xl font-semibold">Admin Dashboard</h1>

    <div class="flex gap-4 text-sm">
      <router-link to="/admin/users" class="text-blue-600">Users</router-link>
      <router-link to="/admin/teams" class="text-blue-600">Teams</router-link>
    </div>

    <p v-if="loading" class="text-gray-500">Loading stats...</p>
    <p v-else-if="error" class="text-red-500">{{ error }}</p>

    <div v-else-if="stats" class="grid grid-cols-2 sm:grid-cols-4 gap-4">
      <div class="border rounded-lg p-4 bg-white">
        <p class="text-xs text-gray-500 mb-1">Total users</p>
        <p class="text-2xl font-semibold">{{ stats.totalUsers }}</p>
      </div>
      <div class="border rounded-lg p-4 bg-white">
        <p class="text-xs text-gray-500 mb-1">Total teams</p>
        <p class="text-2xl font-semibold">{{ stats.totalTeams }}</p>
      </div>
      <div class="border rounded-lg p-4 bg-white">
        <p class="text-xs text-gray-500 mb-1">Total projects</p>
        <p class="text-2xl font-semibold">{{ stats.totalProjects }}</p>
      </div>
      <div class="border rounded-lg p-4 bg-white">
        <p class="text-xs text-gray-500 mb-1">Total tasks</p>
        <p class="text-2xl font-semibold">{{ stats.totalTasks }}</p>
      </div>
    </div>
  </div>
</template>
