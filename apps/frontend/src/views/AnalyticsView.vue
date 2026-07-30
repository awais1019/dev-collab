<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useRoute } from "vue-router";
import { toast } from "vue-sonner";
import type { TAnalyticsResponse } from "@dev-collab/shared";
import { useTeamStore } from "../stores/team.store.js";
import { fetchTeamAnalyticsRequest } from "../services/analytics.service.js";
import StatusBreakdownChart from "../components/StatusBreakdownChart.vue";
import WeeklyCompletionChart from "../components/WeeklyCompletionChart.vue";
import ProjectBreakdownTable from "../components/ProjectBreakdownTable.vue";
import { Card } from "../components/ui/card";
import { Skeleton } from "../components/ui/skeleton";
import PageHeader from "../components/PageHeader.vue";

const route = useRoute();
const teamStore = useTeamStore();

const teamId = route.params.teamId as string;

// read-only, single-consumer view — local state instead of a Pinia store,
// unlike ActivityFeed's keyed store (which needed to support many
// concurrently-mounted, independently-paginated feeds at once).
const analytics = ref<TAnalyticsResponse | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);

async function loadAnalytics() {
  loading.value = true;
  error.value = null;
  try {
    analytics.value = await fetchTeamAnalyticsRequest(teamId);
  } catch (err: any) {
    const message = err.response?.data?.error ?? "Failed to load analytics";
    error.value = message;
    toast.error(message);
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  // currentTeam may be empty on a direct navigation/refresh — same auto-load
  // guard as ProjectListView.vue.
  if (!teamStore.currentTeam || teamStore.currentTeam._id !== teamId) {
    await teamStore.fetchTeamById(teamId);
  }
  if (teamStore.currentTeam) {
    await loadAnalytics();
  }
});
</script>

<template>
  <div class="p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
    <PageHeader title="Analytics" />

    <p
      v-if="!teamStore.currentTeam && !teamStore.loading"
      class="text-gray-500"
    >
      No team selected.
    </p>
    <div v-else-if="teamStore.loading || loading" class="space-y-6">
      <Card class="p-4 space-y-2">
        <Skeleton class="h-3 w-24" />
        <Skeleton class="h-7 w-12" />
      </Card>
      <div class="grid gap-6 sm:grid-cols-2">
        <Card class="p-4">
          <Skeleton class="h-64 w-full" />
        </Card>
        <Card class="p-4">
          <Skeleton class="h-64 w-full" />
        </Card>
      </div>
    </div>

    <div v-else-if="analytics" class="space-y-6">
      <Card class="p-4">
        <p class="text-xs text-gray-500 mb-1">Overdue tasks</p>
        <p class="text-2xl font-semibold">{{ analytics.overdueCount }}</p>
      </Card>

      <div class="grid gap-6 sm:grid-cols-2">
        <Card class="p-4">
          <h2 class="text-sm font-semibold text-gray-600 mb-3">
            Tasks by status
          </h2>
          <StatusBreakdownChart :status-counts="analytics.taskCountByStatus" />
        </Card>

        <Card class="p-4">
          <h2 class="text-sm font-semibold text-gray-600 mb-3">
            Tasks by priority
          </h2>
          <ul class="space-y-1 text-sm">
            <li
              v-for="p in analytics.taskCountByPriority"
              :key="p.priority"
              class="flex justify-between"
            >
              <span class="text-gray-600">Priority {{ p.priority }}</span>
              <span class="font-medium">{{ p.count }}</span>
            </li>
          </ul>
        </Card>
      </div>

      <Card class="p-4">
        <h2 class="text-sm font-semibold text-gray-600 mb-3">
          Tasks completed per week (last 8 weeks)
        </h2>
        <WeeklyCompletionChart :weeks="analytics.completedPerWeek" />
      </Card>

      <Card class="p-4">
        <h2 class="text-sm font-semibold text-gray-600 mb-3">
          Per-project breakdown
        </h2>
        <ProjectBreakdownTable :projects="analytics.projectBreakdown" />
      </Card>
    </div>
  </div>
</template>
