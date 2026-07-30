<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { toast } from "vue-sonner";
import type { TAnalyticsResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import { fetchTeamAnalyticsRequest } from "../services/analytics.service.js";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Skeleton } from "../components/ui/skeleton";
import { Avatar, AvatarImage, AvatarFallback } from "../components/ui/avatar";
// note: shadcn's Input wraps its <input> with v-model internally, which
// Vue explicitly doesn't support for type="file" (browsers restrict
// programmatically setting a file input's value) — kept native here.

const authStore = useAuthStore();
const teamStore = useTeamStore();

// avatarUrl is a relative path from the backend's static mount
// (/uploads/avatars/...), served from a different origin than the
// frontend — prefix it with the API's origin (VITE_API_URL minus its
// trailing /api) to get a loadable <img> src.
const API_ORIGIN = (import.meta.env.VITE_API_URL as string).replace(
  /\/api\/?$/,
  "",
);
const avatarSrc = computed(() =>
  authStore.user?.avatarUrl ? `${API_ORIGIN}${authStore.user.avatarUrl}` : null,
);

const selectedFile = ref<File | null>(null);
const isUploading = ref(false);

function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  selectedFile.value = input.files?.[0] ?? null;
}

async function handleUpload() {
  if (!selectedFile.value) return;
  isUploading.value = true;
  try {
    await authStore.updateAvatar(selectedFile.value);
    selectedFile.value = null;
  } catch {
    // authStore.error already set
  } finally {
    isUploading.value = false;
  }
}

// condensed team overview — reuses the existing team analytics endpoint,
// same local-ref pattern as AnalyticsView.vue (single consumer, no store).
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
    await teamStore.fetchTeams();
  }
  if (teamStore.currentTeam) {
    await loadAnalytics(teamStore.currentTeam._id);
  }
});
</script>

<template>
  <div class="p-4 sm:p-6 space-y-6">
    <h1 class="text-xl font-semibold">Dashboard</h1>

    <Card class="p-4">
      <div class="flex items-center gap-4">
        <Avatar class="size-16 border">
          <AvatarImage v-if="avatarSrc" :src="avatarSrc" alt="Your avatar" />
          <AvatarFallback class="text-lg">
            {{ authStore.user?.name?.[0]?.toUpperCase() ?? "?" }}
          </AvatarFallback>
        </Avatar>

        <div>
          <p>Welcome, {{ authStore.user?.name }}</p>
          <form
            @submit.prevent="handleUpload"
            class="flex items-center gap-2 mt-2"
          >
            <input
              type="file"
              accept="image/*"
              class="text-xs"
              :disabled="isUploading"
              @change="handleFileChange"
            />
            <Button
              type="submit"
              size="xs"
              :disabled="!selectedFile || isUploading"
            >
              {{ isUploading ? "Uploading..." : "Update avatar" }}
            </Button>
          </form>
        </div>
      </div>
    </Card>

    <!-- zero teams: empty state as invitation to act -->
    <div
      v-if="teamStore.loading && teamStore.teams.length === 0"
      class="grid grid-cols-2 sm:grid-cols-4 gap-4"
    >
      <Card v-for="i in 4" :key="i" class="p-4 space-y-2">
        <Skeleton class="h-3 w-20" />
        <Skeleton class="h-7 w-12" />
      </Card>
    </div>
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

    <!-- teams exist, none selected yet -->
    <Card v-else-if="!teamStore.currentTeam" class="p-8 text-center space-y-3">
      <p class="text-gray-500">
        Select a team from the switcher in the sidebar to see its overview.
      </p>
      <router-link to="/teams" class="text-primary text-sm"
        >Your Teams</router-link
      >
    </Card>

    <!-- team selected: condensed analytics -->
    <div v-else class="space-y-3">
      <div
        v-if="analyticsLoading"
        class="grid grid-cols-2 sm:grid-cols-4 gap-4"
      >
        <Card v-for="i in 4" :key="i" class="p-4 space-y-2">
          <Skeleton class="h-3 w-20" />
          <Skeleton class="h-7 w-12" />
        </Card>
      </div>
      <div v-else-if="analytics" class="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card class="p-4">
          <p class="text-xs text-gray-500 mb-1">Overdue</p>
          <p class="text-2xl font-semibold text-destructive">
            {{ analytics.overdueCount }}
          </p>
        </Card>
        <Card class="p-4">
          <p class="text-xs text-gray-500 mb-1">To Do</p>
          <p class="text-2xl font-semibold">
            {{ analytics.taskCountByStatus.todo }}
          </p>
        </Card>
        <Card class="p-4">
          <p class="text-xs text-gray-500 mb-1">In Progress</p>
          <p class="text-2xl font-semibold">
            {{ analytics.taskCountByStatus["in-progress"] }}
          </p>
        </Card>
        <Card class="p-4">
          <p class="text-xs text-gray-500 mb-1">Done</p>
          <p class="text-2xl font-semibold">
            {{ analytics.taskCountByStatus.done }}
          </p>
        </Card>
      </div>

      <router-link
        :to="`/teams/${teamStore.currentTeam._id}/analytics`"
        class="inline-block text-primary text-sm"
      >
        View full analytics →
      </router-link>
    </div>
  </div>
</template>
