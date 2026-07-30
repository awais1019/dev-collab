<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useTeamStore } from "../stores/team.store.ts";
import TeamCard from "../components/TeamCard.vue";
import TeamFormModal from "../components/TeamFormModal.vue";
import { Skeleton } from "../components/ui/skeleton";
import { Button } from "../components/ui/button";
import PageHeader from "../components/PageHeader.vue";

const teamStore = useTeamStore();
const showCreateModal = ref(false);

onMounted(() => {
  teamStore.fetchTeams();
});
</script>

<template>
  <div class="p-4 sm:p-6 max-w-3xl mx-auto">
    <PageHeader title="My Teams">
      <Button size="sm" @click="showCreateModal = true">+ New Team</Button>
    </PageHeader>

    <div v-if="teamStore.loading" class="grid gap-3">
      <Skeleton v-for="i in 3" :key="i" class="h-20 w-full rounded-lg" />
    </div>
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
