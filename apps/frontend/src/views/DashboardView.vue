<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { toast } from "vue-sonner";
import type { TAnalyticsResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { fetchTeamAnalyticsRequest } from "../services/analytics.service.js";
import StatusBreakdownChart from "../components/StatusBreakdownChart.vue";
import WeeklyCompletionChart from "../components/WeeklyCompletionChart.vue";
import ProjectBreakdownTable from "../components/ProjectBreakdownTable.vue";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import StatGridSkeleton from "../components/skeletons/StatGridSkeleton.vue";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../components/ui/popover";
import {
  AlertCircleIcon,
  CircleIcon,
  CircleDotIcon,
  CircleCheckIcon,
  ChevronDownIcon,
} from "@lucide/vue";

const authStore = useAuthStore();
const teamStore = useTeamStore();

// team analytics — condensed KPI cards plus the full chart set below them,
// both driven off the SAME fetchTeamAnalyticsRequest() payload (it already
// returns everything, so showing more of it here is free — no second
// request). Analytics used to be its own routed page; it's now folded
// entirely into Dashboard, so this is the only place team analytics render.
// No team/project activity feed exists (activity is strictly task-scoped),
// so this is analytics + quick links only, not a full activity dashboard.
const analytics = ref<TAnalyticsResponse | null>(null);
const analyticsLoading = ref(false);

async function loadAnalytics(teamId: string) {
  analyticsLoading.value = true;
  try {
    analytics.value = await fetchTeamAnalyticsRequest(teamId);
  } catch (err: any) {
    const message = err.response?.data?.error ?? "Failed to load analytics";
    toast.error(message);
  } finally {
    analyticsLoading.value = false;
  }
}

onMounted(async () => {
  if (teamStore.teams.length === 0) {
    // the team picker above filters teamStore.teams client-side (small
    // list), so it needs the effectively-full set, not the store's normal
    // default page size — a generous pageSize keeps that assumption valid.
    await teamStore.fetchTeams({ pageSize: 100 });
  }
  if (teamStore.currentTeam) {
    await loadAnalytics(teamStore.currentTeam._id);
  }
});

// team picker — deliberately NOT TeamSwitcher.vue (that one navigates to
// /teams/:id/projects on select, correct for the sidebar but wrong here:
// Dashboard should select-and-stay, just swapping which team's condensed
// stats are shown). Filters the already-fetched teamStore.teams
// client-side (small list, no separate request) — selecting a team still
// goes through fetchTeamById since teamStore.teams items don't carry the
// full member detail currentTeam needs elsewhere in the app.
const teamPickerOpen = ref(false);
const teamSearch = ref("");
const filteredTeams = computed(() => {
  const q = teamSearch.value.trim().toLowerCase();
  if (!q) return teamStore.teams;
  return teamStore.teams.filter((t) => t.name.toLowerCase().includes(q));
});

async function selectTeam(teamId: string) {
  teamPickerOpen.value = false;
  teamSearch.value = "";
  await teamStore.fetchTeamById(teamId);
  if (teamStore.currentTeam) {
    await loadAnalytics(teamStore.currentTeam._id);
  }
}
</script>

<template>
  <div class="p-4 sm:p-6 max-w-8xl mx-auto space-y-6">
    <h1 class="text-xl font-semibold">Dashboard</h1>
    <p class="text-gray-500">Welcome, {{ authStore.user?.name }}</p>

    <!-- zero teams: empty state as invitation to act -->
    <StatGridSkeleton
      v-if="teamStore.loading && teamStore.teams.length === 0"
      :count="4"
    />
    <Card
      v-else-if="teamStore.teams.length === 0"
      class="p-8 text-center space-y-3"
    >
      <p class="text-gray-500">
        You're not part of any teams yet. Create one to get started.
      </p>
      <Button as-child size="sm">
        <router-link to="/teams">Create a team</router-link>
      </Button>
    </Card>

    <!-- teams exist: team picker, always shown, plus either a
    no-team-selected prompt or condensed analytics below it -->
    <div v-else class="space-y-4">
      <Popover v-model:open="teamPickerOpen">
        <PopoverTrigger as-child>
          <Button variant="outline" size="sm" class="w-64 justify-between">
            <span class="truncate">{{
              teamStore.currentTeam?.name ?? "Select a team"
            }}</span>
            <ChevronDownIcon class="size-4 text-muted-foreground shrink-0" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" class="w-64 space-y-2">
          <Input
            v-model="teamSearch"
            placeholder="Search teams..."
            class="h-8"
          />
          <div class="max-h-48 space-y-0.5 overflow-y-auto">
            <button
              v-for="team in filteredTeams"
              :key="team._id"
              class="flex w-full items-center rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
              @click="selectTeam(team._id)"
            >
              {{ team.name }}
            </button>
            <p
              v-if="filteredTeams.length === 0"
              class="px-2 py-1.5 text-xs text-muted-foreground"
            >
              No teams match "{{ teamSearch }}"
            </p>
          </div>
        </PopoverContent>
      </Popover>

      <!-- no team selected yet -->
      <Card v-if="!teamStore.currentTeam" class="p-8 text-center space-y-3">
        <p class="text-gray-500">Select a team above to see its overview.</p>
      </Card>

      <!-- team selected: condensed KPI cards + the full analytics chart
      set below them, both from the one already-fetched payload -->
      <div v-else class="space-y-6">
        <StatGridSkeleton v-if="analyticsLoading" :count="4" with-charts />

        <div v-else-if="analytics" class="space-y-6">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card class="p-4">
              <div class="flex items-center gap-1.5 mb-1">
                <AlertCircleIcon class="size-3.5 text-destructive" />
                <p class="text-xs text-gray-500">Overdue</p>
              </div>
              <p class="text-2xl font-semibold text-destructive">
                {{ analytics.overdueCount }}
              </p>
            </Card>
            <Card class="p-4">
              <div class="flex items-center gap-1.5 mb-1">
                <CircleIcon class="size-3.5 text-status-todo" />
                <p class="text-xs text-gray-500">To Do</p>
              </div>
              <p class="text-2xl font-semibold">
                {{ analytics.taskCountByStatus.todo }}
              </p>
            </Card>
            <Card class="p-4">
              <div class="flex items-center gap-1.5 mb-1">
                <CircleDotIcon class="size-3.5 text-status-in-progress" />
                <p class="text-xs text-gray-500">In Progress</p>
              </div>
              <p class="text-2xl font-semibold">
                {{ analytics.taskCountByStatus["in-progress"] }}
              </p>
            </Card>
            <Card class="p-4">
              <div class="flex items-center gap-1.5 mb-1">
                <CircleCheckIcon class="size-3.5 text-status-done" />
                <p class="text-xs text-gray-500">Done</p>
              </div>
              <p class="text-2xl font-semibold">
                {{ analytics.taskCountByStatus.done }}
              </p>
            </Card>
          </div>

          <div class="grid gap-6 sm:grid-cols-2">
            <Card class="p-4">
              <h2 class="text-sm font-semibold text-gray-600 mb-3">
                Tasks by status
              </h2>
              <StatusBreakdownChart
                :status-counts="analytics.taskCountByStatus"
              />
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
    </div>
  </div>
</template>
