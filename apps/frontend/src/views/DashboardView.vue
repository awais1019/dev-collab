<script setup lang="ts">
import { useAuthStore } from "../stores/auth.store.js";
const authStore = useAuthStore();
</script>

<template>
  <div class="p-6">
    <h1 class="text-xl font-semibold">Dashboard</h1>
    <p>Welcome, {{ authStore.user?.name }}</p>
    <router-link to="/teams" class="mt-4 inline-block text-blue-600 text-sm"
      >My Teams</router-link
    >
  </div>
</template>
