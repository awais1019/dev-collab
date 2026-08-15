<script setup lang="ts">
// generic placeholder for a KPI stat-card row — used by Dashboard and Admin
// Dashboard so both read as the same shape (label line + value line per
// card).
import { Card } from "../ui/card";
import { Skeleton } from "../ui/skeleton";

withDefaults(
  defineProps<{
    count?: number;
  }>(),
  { count: 4 },
);
</script>

<template>
  <!-- must match both real consumers' grid ladder (DashboardView.vue and,
  since this session, AdminDashboardView.vue — see that file's comment)
  exactly, or the loaded content visibly reflows the instant the skeleton
  is swapped out. -->
  <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
    <Card v-for="i in count" :key="i" class="p-4 space-y-2">
      <Skeleton class="h-3 w-20" />
      <Skeleton class="h-7 w-12" />
    </Card>
  </div>
</template>
