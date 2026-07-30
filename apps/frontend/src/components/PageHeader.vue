<script setup lang="ts">
defineProps<{
  title: string;
}>();
</script>

<template>
  <div class="flex justify-between items-center gap-4 mb-6">
    <h1 class="text-xl font-semibold">{{ title }}</h1>
    <div class="flex items-center gap-3">
      <slot />
    </div>
  </div>
</template>
