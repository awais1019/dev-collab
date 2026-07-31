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
  <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <Card v-for="i in count" :key="i" class="p-4 space-y-2">
      <Skeleton class="h-3 w-20" />
      <Skeleton class="h-7 w-12" />
    </Card>
  </div>
</template>
