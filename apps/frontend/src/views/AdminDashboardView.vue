<script setup lang="ts">
import { ref, onMounted } from "vue";
import { toast } from "vue-sonner";
import type { TAdminStatsResponse } from "@dev-collab/shared";
import { fetchAdminStatsRequest } from "../services/admin.service.js";
import { Card } from "../components/ui/card";
import PageHeader from "../components/PageHeader.vue";
import StatGridSkeleton from "../components/skeletons/StatGridSkeleton.vue";
import ErrorState from "../components/ErrorState.vue";

// platform-wide, single-consumer, read-only — local state (one mounted
// instance at a time, no need for a store).
const stats = ref<TAdminStatsResponse | null>(null);
// starts true (not false) — this view always fetches unconditionally on
// mount, and onMounted only runs after the first render, so `loading`
// starting false would render neither the skeleton nor the error/data
// branch for one frame.
const loading = ref(true);
const error = ref<string | null>(null);

async function load() {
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
}

onMounted(load);
</script>

<template>
  <div class="p-4 sm:p-6 max-w-8xl mx-auto space-y-6">
    <PageHeader title="Admin Dashboard" />

    <!-- kept as real navigation, not removed as "redundant with the
    sidebar" — the sidebar only links to /admin (this page), it has no
    nested Users/Teams links, so this row is the only way to reach them. -->
    <div class="flex gap-4 text-sm">
      <router-link to="/admin/users" class="text-primary">Users</router-link>
      <router-link to="/admin/teams" class="text-primary">Teams</router-link>
    </div>

    <StatGridSkeleton v-if="loading" :count="4" />

    <ErrorState v-else-if="!stats" :message="error" @retry="load" />

    <!-- 1/2/4 ladder matches StatGridSkeleton.vue and DashboardView.vue's
    own KPI grid — was locked to 2 columns from 320px, cramped for a label
    like "Total projects" plus its value at the narrowest supported width. -->
    <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
