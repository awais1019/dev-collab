<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useTeamStore } from "../stores/team.store.ts";
import TeamCard from "../components/teamCard.vue";
import TeamFormModal from "../components/teamFormModal.vue";

const teamStore = useTeamStore();
const showCreateModal = ref(false);

onMounted(() => {
  teamStore.fetchTeams();
});
</script>

<template>
  <div class="p-6 max-w-3xl mx-auto">
    <div class="flex justify-between items-center mb-6">
      <h1 class="text-xl font-semibold">My Teams</h1>
      <button
        class="bg-blue-600 text-white px-4 py-2 rounded text-sm"
        @click="showCreateModal = true"
      >
        + New Team
      </button>
    </div>

    <p v-if="teamStore.loading" class="text-gray-500">Loading teams...</p>
    <p v-else-if="teamStore.error" class="text-red-500">
      {{ teamStore.error }}
    </p>
    <p v-else-if="teamStore.teams.length === 0" class="text-gray-500">
      You're not part of any teams yet. Create one to get started.
    </p>

    <div v-else class="grid gap-3">
      <TeamCard v-for="team in teamStore.teams" :key="team._id" :team="team" />
    </div>

    <TeamFormModal
      v-if="showCreateModal"
      @close="showCreateModal = false"
      @created="showCreateModal = false"
    />
  </div>
</template>
