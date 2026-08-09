<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { useRoute } from "vue-router";
import { useTeamStore } from "../stores/team.store.js";
import TeamMemberList from "../components/TeamMemberList.vue";
import AddMemberDialog from "../components/AddMemberDialog.vue";
import PageHeader from "../components/PageHeader.vue";
import { Button } from "../components/ui/button";
import { Skeleton } from "../components/ui/skeleton";
import TableSkeleton from "../components/skeletons/TableSkeleton.vue";
import ErrorState from "../components/ErrorState.vue";

const route = useRoute();
const teamStore = useTeamStore();

const teamId = route.params.teamId as string;

// see ProjectDetailView.vue's hasAttemptedLoad for why this exists.
const hasAttemptedLoad = ref(false);

async function load() {
  await teamStore.fetchTeamById(teamId);
  hasAttemptedLoad.value = true;
}

onMounted(load);

const title = computed(() =>
  teamStore.currentTeam ? `${teamStore.currentTeam.name} / Members` : "Members",
);

// UI-convenience only — the backend (POST /teams/:id/members,
// GET /teams/:id/eligible-members) is admin-only and is the real
// enforcement. Without this the button was shown to every member; clicking
// it as a plain member silently opened an always-empty dialog (the 403 from
// AddMemberDialog's own eligible-members fetch has no catch handler to
// surface it). Same `isAdmin` convention TeamMemberList.vue already uses.
const isAdmin = computed(
  () => teamStore.currentUserRoleInCurrentTeam === "admin",
);

const showAddDialog = ref(false);
</script>

<template>
  <div class="p-4 sm:p-6 max-w-8xl mx-auto">
    <div
      v-if="(teamStore.loading && !teamStore.currentTeam) || !hasAttemptedLoad"
      class="space-y-6"
    >
      <Skeleton class="h-8 w-64" />
      <Skeleton class="h-4 w-32" />
      <TableSkeleton :columns="3" :rows="4" avatar-first-col />
    </div>

    <ErrorState
      v-else-if="!teamStore.currentTeam"
      :message="teamStore.error"
      @retry="load"
    />

    <template v-else>
      <PageHeader :title="title">
        <Button v-if="isAdmin" size="sm" @click="showAddDialog = true">
          + Add Member
        </Button>
      </PageHeader>

      <router-link to="/teams" class="inline-block mb-6 text-primary text-sm">
        ← Back to Teams
      </router-link>

      <TeamMemberList :team="teamStore.currentTeam" />
    </template>

    <AddMemberDialog
      v-if="showAddDialog"
      :team-id="teamId"
      @close="showAddDialog = false"
    />
  </div>
</template>
