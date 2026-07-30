<script setup lang="ts">
import { Button } from "./ui/button";
import { ListIcon, LayoutGridIcon } from "@lucide/vue";

defineProps<{
  modelValue: "list" | "grid";
}>();

const emit = defineEmits<{
  "update:modelValue": [mode: "list" | "grid"];
}>();
</script>

<template>
  <div class="inline-flex items-center rounded-md border p-0.5">
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      :class="modelValue === 'list' && 'bg-accent'"
      aria-label="List view"
      :aria-pressed="modelValue === 'list'"
      @click="emit('update:modelValue', 'list')"
    >
      <ListIcon class="size-4" />
    </Button>
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      :class="modelValue === 'grid' && 'bg-accent'"
      aria-label="Grid view"
      :aria-pressed="modelValue === 'grid'"
      @click="emit('update:modelValue', 'grid')"
    >
      <LayoutGridIcon class="size-4" />
    </Button>
  </div>
</template>
