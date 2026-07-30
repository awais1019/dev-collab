<script setup lang="ts">
import { ref, onMounted } from "vue";
import { toast } from "vue-sonner";
import type { TAdminStatsResponse } from "@dev-collab/shared";
import { fetchAdminStatsRequest } from "../services/admin.service.js";
import { Card } from "../components/ui/card";
import { Skeleton } from "../components/ui/skeleton";
import PageHeader from "../components/PageHeader.vue";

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
    const message = err.response?.data?.error ?? "Failed to load stats";
    error.value = message;
    toast.error(message);
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="p-4 sm:p-6 max-w-3xl mx-auto space-y-6">
    <PageHeader title="Admin Dashboard" />

    <!-- kept as real navigation, not removed as "redundant with the
    sidebar" — the sidebar only links to /admin (this page), it has no
    nested Users/Teams links, so this row is the only way to reach them. -->
    <div class="flex gap-4 text-sm">
      <router-link to="/admin/users" class="text-primary">Users</router-link>
      <router-link to="/admin/teams" class="text-primary">Teams</router-link>
    </div>

    <div v-if="loading" class="grid grid-cols-2 sm:grid-cols-4 gap-4">
      <Card v-for="i in 4" :key="i" class="p-4 space-y-2">
        <Skeleton class="h-3 w-20" />
        <Skeleton class="h-7 w-12" />
      </Card>
    </div>

    <div v-else-if="stats" class="grid grid-cols-2 sm:grid-cols-4 gap-4">
      <Card class="p-4">
        <p class="text-xs text-gray-500 mb-1">Total users</p>
        <p class="text-2xl font-semibold">{{ stats.totalUsers }}</p>
      </Card>
      <Card class="p-4">
        <p class="text-xs text-gray-500 mb-1">Total teams</p>
        <p class="text-2xl font-semibold">{{ stats.totalTeams }}</p>
      </Card>
      <Card class="p-4">
        <p class="text-xs text-gray-500 mb-1">Total projects</p>
        <p class="text-2xl font-semibold">{{ stats.totalProjects }}</p>
      </Card>
      <Card class="p-4">
        <p class="text-xs text-gray-500 mb-1">Total tasks</p>
        <p class="text-2xl font-semibold">{{ stats.totalTasks }}</p>
      </Card>
    </div>
  </div>
</template>
