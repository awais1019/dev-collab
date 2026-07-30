<script setup lang="ts">
// generic placeholder for a feed-style list row — used by Comments,
// Activity, and Notifications loading states (previously each hand-rolled
// its own block). Comments/Activity rows show an avatar dot next to the
// text; Notifications don't (NotificationItem has no avatar), hence the
// `avatar` toggle rather than forcing every consumer into one exact shape.
import { Skeleton } from "../ui/skeleton";

withDefaults(
  defineProps<{
    count?: number;
    avatar?: boolean;
  }>(),
  { count: 2, avatar: true },
);
</script>

<template>
  <div class="space-y-2">
    <div v-for="i in count" :key="i" class="flex items-center gap-1.5">
      <Skeleton v-if="avatar" class="size-4 shrink-0 rounded-full" />
      <Skeleton v-if="avatar" class="h-3 w-full max-w-[16rem]" />
      <Skeleton v-else class="h-10 w-full" />
    </div>
  </div>
</template>
