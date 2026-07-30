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
import { Skeleton } from "../components/ui/skeleton";
import { Button } from "../components/ui/button";
import PageHeader from "../components/PageHeader.vue";

// read-only oversight — no action column, no mutating team endpoint is
// ever called from here. Team management stays owner-only (Day 5 rules).
const teams = ref<TAdminTeamResponse[]>([]);
const nextCursor = ref<string | null>(null);
const loading = ref(false);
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
  <div class="p-4 sm:p-6 max-w-3xl mx-auto space-y-4">
    <PageHeader title="Teams" />

    <div v-if="loading && teams.length === 0" class="space-y-2">
      <Skeleton v-for="i in 5" :key="i" class="h-10 w-full" />
    </div>
    <p v-else-if="teams.length === 0" class="text-gray-500">No teams.</p>

    <div v-else class="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Owner</TableHead>
            <TableHead>Members</TableHead>
            <TableHead>Created</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="team in teams" :key="team._id">
            <TableCell>{{ team.name }}</TableCell>
            <TableCell>{{ team.ownerName }}</TableCell>
            <TableCell>{{ team.memberCount }}</TableCell>
            <TableCell class="font-mono text-xs">
              {{ new Date(team.createdAt).toLocaleDateString() }}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>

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
