<script setup lang="ts">
// loading silhouette for a chart widget — a shape approximation, not a
// pixel-accurate clone, so DashboardView's loading state reads as
// bars/line rather than a generic rectangle.
import { Skeleton } from "../ui/skeleton";

defineProps<{
  variant: "bars" | "line";
}>();

const barHeights = ["h-16", "h-28", "h-20", "h-32", "h-12"];
const lineOffsets = ["mt-8", "mt-4", "mt-10", "mt-2", "mt-6"];
</script>

<template>
  <div v-if="variant === 'bars'" class="flex h-40 items-end gap-2">
    <Skeleton
      v-for="h in barHeights"
      :key="h"
      :class="h"
      class="flex-1 rounded-t-md"
    />
  </div>
  <div v-else class="flex h-40 items-center gap-3">
    <div v-for="m in lineOffsets" :key="m" :class="m" class="flex-1">
      <Skeleton class="size-2 rounded-full" />
    </div>
  </div>
</template>
