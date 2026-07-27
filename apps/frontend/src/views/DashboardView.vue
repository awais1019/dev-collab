<script setup lang="ts">
import { useAuthStore } from '../stores/auth.store.js';
const authStore = useAuthStore();
</script>

<template>
  <div class="p-6">
    <h1 class="text-xl font-semibold">Dashboard</h1>
    <p>Welcome, {{ authStore.user?.name }}</p>
    <button @click="authStore.logout()" class="mt-4 text-sm text-red-500">Log out</button>
    <router-link to="/teams" class="text-blue-600 text-sm">My Teams</router-link>
  </div>
</template>