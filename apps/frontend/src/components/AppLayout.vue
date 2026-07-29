<script setup lang="ts">
import { useAuthStore } from "../stores/auth.store.js";
import NotificationBell from "./NotificationBell.vue";

const authStore = useAuthStore();
</script>

<template>
  <div class="min-h-screen">
    <div class="flex justify-between items-center px-6 py-3 border-b bg-white">
      <span class="font-semibold">dev-collab</span>
      <div class="flex items-center gap-4">
        <!-- most users never see this — only rendered for platform admins -->
        <router-link
          v-if="authStore.user?.role === 'admin'"
          to="/admin"
          class="text-sm text-blue-600"
        >
          Admin
        </router-link>
        <NotificationBell />
        <button class="text-sm text-red-500" @click="authStore.logout()">
          Log out
        </button>
      </div>
    </div>

    <slot />
  </div>
</template>
