<script setup lang="ts">
import { onMounted, computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useAuthStore } from "../stores/auth.store.js";
import TeamMemberList from "../components/TeamMemberList.vue";
import { useTeamStore } from "../stores/team.store.ts";

const route = useRoute();
const router = useRouter();
const teamStore = useTeamStore();
const authStore = useAuthStore();

const teamId = route.params.id as string;

const isOwner = computed(
  () => teamStore.currentTeam?.owner === authStore.user?.id,
);

onMounted(() => {
  teamStore.fetchTeamById(teamId);
});

async function handleDeleteTeam() {
  if (
    !confirm(
      "Delete this team? This will also delete all its projects, tasks, and comments. This cannot be undone.",
    )
  ) {
    return;
  }
  try {
    await teamStore.deleteTeam(teamId);
    router.push("/teams");
  } catch {
    // teamStore.error already set, will show on next render if user stays on page
  }
}
</script>

<template>
  <div class="p-6 max-w-3xl mx-auto">
    <p v-if="teamStore.loading" class="text-gray-500">Loading team...</p>
    <p v-else-if="teamStore.error" class="text-red-500">
      {{ teamStore.error }}
    </p>

    <div v-else-if="teamStore.currentTeam">
      <div class="flex justify-between items-start mb-6">
        <h1 class="text-xl font-semibold">{{ teamStore.currentTeam.name }}</h1>
        <button
          v-if="isOwner"
          class="text-red-500 text-sm border border-red-500 rounded px-3 py-1"
          @click="handleDeleteTeam"
        >
          Delete Team
        </button>
      </div>

      <router-link
        :to="`/teams/${teamId}/projects`"
        class="inline-block mb-6 mr-4 text-blue-600 text-sm"
      >
        View Projects →
      </router-link>
      <router-link
        :to="`/teams/${teamId}/analytics`"
        class="inline-block mb-6 text-blue-600 text-sm"
      >
        View Analytics →
      </router-link>

      <TeamMemberList :team="teamStore.currentTeam" />
    </div>
  </div>
</template>
