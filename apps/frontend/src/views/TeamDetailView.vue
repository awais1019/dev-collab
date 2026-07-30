<script setup lang="ts">
import { onMounted, computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { useAuthStore } from "../stores/auth.store.js";
import TeamMemberList from "../components/TeamMemberList.vue";
import ConfirmDialog from "../components/ConfirmDialog.vue";
import { Skeleton } from "../components/ui/skeleton";
import { Button } from "../components/ui/button";
import PageHeader from "../components/PageHeader.vue";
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

const deleteDialogOpen = ref(false);

async function confirmDeleteTeam() {
  deleteDialogOpen.value = false;
  try {
    await teamStore.deleteTeam(teamId);
    router.push("/teams");
  } catch {
    // teamStore.error already set, will show on next render if user stays on page
  }
}
</script>

<template>
  <div class="p-4 sm:p-6 max-w-3xl mx-auto">
    <div v-if="teamStore.loading" class="space-y-3">
      <Skeleton class="h-6 w-48" />
      <Skeleton class="h-4 w-full max-w-sm" />
      <Skeleton class="h-4 w-full max-w-sm" />
    </div>

    <div v-else-if="teamStore.currentTeam">
      <PageHeader :title="teamStore.currentTeam.name">
        <Button
          v-if="isOwner"
          variant="outline"
          size="sm"
          class="text-destructive border-destructive hover:bg-destructive/10"
          @click="deleteDialogOpen = true"
        >
          Delete Team
        </Button>
      </PageHeader>

      <router-link
        :to="`/teams/${teamId}/projects`"
        class="inline-block mb-6 mr-4 text-primary text-sm"
      >
        View Projects →
      </router-link>
      <router-link
        :to="`/teams/${teamId}/analytics`"
        class="inline-block mb-6 text-primary text-sm"
      >
        View Analytics →
      </router-link>

      <TeamMemberList :team="teamStore.currentTeam" />
    </div>

    <ConfirmDialog
      v-model:open="deleteDialogOpen"
      description="Delete this team? This will also delete all its projects, tasks, and comments. This cannot be undone."
      @confirm="confirmDeleteTeam"
    />
  </div>
</template>
