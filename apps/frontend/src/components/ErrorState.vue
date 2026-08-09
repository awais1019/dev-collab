<script setup lang="ts">
// Shared "the fetch failed" state — every list/detail view previously wrote
// its `error` ref (auth/team/project/task/comment/notification/activity
// stores, plus the 3 local admin refs) but never rendered it: the templates
// went straight from `v-if="loading"` to `v-else-if="data"` with no
// `v-else`, so a failed fetch just rendered nothing (or, on the admin list
// views, the misleading "No users."/"No teams." empty state). This is the
// `v-else` for those branches — retry re-runs whatever fetch the caller
// passes in.
import { CircleAlertIcon } from "@lucide/vue";
import { Button } from "./ui/button";

defineProps<{
  message?: string | null;
}>();
const emit = defineEmits<{ retry: [] }>();
</script>

<template>
  <div
    class="flex flex-col items-center justify-center gap-3 py-12 text-center"
  >
    <CircleAlertIcon class="size-8 text-destructive" />
    <p class="text-sm text-muted-foreground max-w-sm">
      {{ message || "Something went wrong." }}
    </p>
    <Button variant="outline" size="sm" @click="emit('retry')"> Retry </Button>
  </div>
</template>
