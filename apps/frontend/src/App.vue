<script setup lang="ts">
import { useRoute } from "vue-router";
import AppShell from "./components/AppShell.vue";
import { Toaster } from "@/components/ui/sonner";

const route = useRoute();
</script>

<template>
  <AppShell v-if="route.meta.requiresAuth">
    <RouterView />
  </AppShell>
  <RouterView v-else />
  <Toaster />
</template>
