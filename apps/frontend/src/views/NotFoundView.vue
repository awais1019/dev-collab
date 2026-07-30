<script setup lang="ts">
import { Button } from "../components/ui/button";
</script>

<template>
  <div
    class="min-h-screen flex flex-col items-center justify-center p-6 text-center gap-3"
  >
    <p class="font-mono text-sm text-muted-foreground">404</p>
    <h1 class="text-xl font-semibold">Page not found</h1>
    <p class="text-gray-500 max-w-sm">
      The page you're looking for doesn't exist or may have moved.
    </p>
    <Button as-child size="sm" class="mt-2">
      <router-link to="/dashboard">Back to Dashboard</router-link>
    </Button>
  </div>
</template>
