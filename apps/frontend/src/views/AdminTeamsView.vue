<script setup lang="ts">
import { ref, onMounted } from "vue";
import type { TAdminTeamResponse } from "@dev-collab/shared";
import { fetchAdminTeamsRequest } from "../services/admin.service.js";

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
    error.value = err.response?.data?.error ?? "Failed to load teams";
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
    error.value = err.response?.data?.error ?? "Failed to load more teams";
  } finally {
    loading.value = false;
  }
}

onMounted(loadTeams);
</script>

<template>
  <div class="p-6 max-w-3xl mx-auto space-y-4">
    <h1 class="text-xl font-semibold">Teams</h1>

    <p v-if="loading && teams.length === 0" class="text-gray-500">
      Loading teams...
    </p>
    <p v-else-if="error" class="text-red-500">{{ error }}</p>
    <p v-else-if="teams.length === 0" class="text-gray-500">No teams.</p>

    <table v-else class="w-full text-sm border-collapse">
      <thead>
        <tr class="text-left text-gray-500 border-b">
          <th class="py-1.5 pr-2 font-medium">Name</th>
          <th class="py-1.5 pr-2 font-medium">Owner</th>
          <th class="py-1.5 pr-2 font-medium">Members</th>
          <th class="py-1.5 font-medium">Created</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="team in teams"
          :key="team._id"
          class="border-b last:border-0"
        >
          <td class="py-1.5 pr-2">{{ team.name }}</td>
          <td class="py-1.5 pr-2">{{ team.ownerName }}</td>
          <td class="py-1.5 pr-2">{{ team.memberCount }}</td>
          <td class="py-1.5">
            {{ new Date(team.createdAt).toLocaleDateString() }}
          </td>
        </tr>
      </tbody>
    </table>

    <button
      v-if="nextCursor"
      class="text-xs text-blue-600"
      :disabled="loading"
      @click="loadMore"
    >
      {{ loading ? "Loading..." : "Load more" }}
    </button>
  </div>
</template>
