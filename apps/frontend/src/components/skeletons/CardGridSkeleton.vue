<script setup lang="ts">
// generic placeholder for any card list/grid — used by Teams (Grid view,
// 2 columns) and the Projects list (single column) loading states.
import { Skeleton } from "../ui/skeleton";

withDefaults(
  defineProps<{
    count?: number;
    height?: string;
    cols?: 1 | 2;
  }>(),
  { count: 4, height: "h-32", cols: 2 },
);
</script>

<template>
  <div :class="['grid gap-4', cols === 2 ? 'sm:grid-cols-2' : '']">
    <Skeleton
      v-for="i in count"
      :key="i"
      :class="[height, 'w-full rounded-lg']"
    />
  </div>
</template>
