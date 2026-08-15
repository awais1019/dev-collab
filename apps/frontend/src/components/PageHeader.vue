<script setup lang="ts">
defineProps<{
  title: string;
}>();
</script>

<template>
  <!-- flex-wrap: on a long dynamic title (team/project/task names are
  arbitrary user text) the action slot drops to its own row below the title
  instead of squeezing into it — min-w-0 + break-words on the title is what
  lets it actually shrink/wrap instead of forcing the row wider than its
  container. shrink-0 on the action slot keeps buttons full-size on the
  rows where they do share space with the title. -->
  <div class="flex flex-wrap justify-between items-center gap-x-4 gap-y-2 mb-6">
    <h1 class="min-w-0 break-words text-xl font-semibold">{{ title }}</h1>
    <div class="flex shrink-0 items-center gap-3">
      <slot />
    </div>
  </div>
</template>
