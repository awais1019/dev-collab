<script setup lang="ts">
import { ref, onMounted } from "vue";
import { toast } from "vue-sonner";
import type { TAdminTeamResponse } from "@dev-collab/shared";
import { fetchAdminTeamsRequest } from "../services/admin.service.js";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import { Button } from "../components/ui/button";
import PageHeader from "../components/PageHeader.vue";
import TableSkeleton from "../components/skeletons/TableSkeleton.vue";
import ErrorState from "../components/ErrorState.vue";

// read-only oversight — no action column, no mutating team endpoint is
// ever called from here. Team management stays owner-only (Day 5 rules).
const teams = ref<TAdminTeamResponse[]>([]);
const nextCursor = ref<string | null>(null);
// starts true — see AdminDashboardView.vue's loading ref for why.
const loading = ref(true);
const error = ref<string | null>(null);

async function loadTeams() {
  loading.value = true;
  error.value = null;
  try {
    const res = await fetchAdminTeamsRequest();
    teams.value = res.teams;
    nextCursor.value = res.nextCursor;
  } catch (err: any) {
    const message = err.response?.data?.error ?? "Failed to load teams";
    error.value = message;
    toast.error(message);
  } finally {
    loading.value = false;
  }
}

async function loadMore() {
  if (!nextCursor.value) return;
  loading.value = true;
  error.value = null;
  try {
    const res = await fetchAdminTeamsRequest(nextCursor.value);
    teams.value = [...teams.value, ...res.teams];
    nextCursor.value = res.nextCursor;
  } catch (err: any) {
    const message = err.response?.data?.error ?? "Failed to load more teams";
    error.value = message;
    toast.error(message);
  } finally {
    loading.value = false;
  }
}

onMounted(loadTeams);
</script>

<template>
  <div class="p-4 sm:p-6 max-w-8xl mx-auto space-y-4">
    <PageHeader title="Teams" />

    <TableSkeleton
      v-if="loading && teams.length === 0"
      :columns="4"
      :rows="5"
    />
    <ErrorState
      v-else-if="error && teams.length === 0"
      :message="error"
      @retry="loadTeams"
    />
    <p v-else-if="teams.length === 0" class="text-muted-foreground">
      No teams.
    </p>

    <template v-else>
      <!-- sm and up: real table. Same auto-layout-table truncation fix as
      TeamMemberList.vue. -->
      <div class="hidden overflow-hidden rounded-lg border shadow-sm sm:block">
        <div class="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead class="max-w-40">Owner</TableHead>
                <TableHead class="w-[1%] whitespace-nowrap">Members</TableHead>
                <TableHead class="w-[1%] whitespace-nowrap">Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="team in teams" :key="team._id">
                <TableCell class="max-w-0 w-full truncate">{{
                  team.name
                }}</TableCell>
                <TableCell class="max-w-40 truncate">{{
                  team.ownerName
                }}</TableCell>
                <TableCell class="w-[1%] whitespace-nowrap">{{
                  team.memberCount
                }}</TableCell>
                <TableCell class="w-[1%] whitespace-nowrap font-mono text-xs">
                  {{ new Date(team.createdAt).toLocaleDateString() }}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </div>

      <!-- below sm: stacked cards — same pattern as TeamMemberList.vue. -->
      <ul
        class="divide-y overflow-hidden rounded-lg border shadow-sm sm:hidden"
      >
        <li v-for="team in teams" :key="team._id" class="space-y-1 p-3">
          <p class="font-medium truncate">{{ team.name }}</p>
          <div
            class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
          >
            <span class="min-w-0 truncate">Owner: {{ team.ownerName }}</span>
            <span class="shrink-0">{{ team.memberCount }} members</span>
            <span class="font-mono shrink-0">{{
              new Date(team.createdAt).toLocaleDateString()
            }}</span>
          </div>
        </li>
      </ul>
    </template>

    <Button
      v-if="nextCursor"
      variant="link"
      size="sm"
      class="h-auto p-0"
      :disabled="loading"
      @click="loadMore"
    >
      {{ loading ? "Loading..." : "Load more" }}
    </Button>
  </div>
</template>
