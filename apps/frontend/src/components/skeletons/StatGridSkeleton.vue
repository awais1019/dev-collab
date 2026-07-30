<script setup lang="ts">
// generic placeholder for a KPI stat-card row — used by Dashboard and Admin
// Dashboard so both read as the same shape (label line + value line per
// card), with an optional pair of chart-sized blocks underneath for pages
// that also load charts (Dashboard's analytics section).
import { Card } from "../ui/card";
import { Skeleton } from "../ui/skeleton";

withDefaults(
  defineProps<{
    count?: number;
    withCharts?: boolean;
  }>(),
  { count: 4, withCharts: false },
);
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Card v-for="i in count" :key="i" class="p-4 space-y-2">
        <Skeleton class="h-3 w-20" />
        <Skeleton class="h-7 w-12" />
      </Card>
    </div>
    <div v-if="withCharts" class="grid gap-4 sm:grid-cols-2">
      <Card class="p-4">
        <Skeleton class="h-64 w-full" />
      </Card>
      <Card class="p-4">
        <Skeleton class="h-64 w-full" />
      </Card>
    </div>
  </div>
</template>
