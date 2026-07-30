<script setup lang="ts">
// generic sort control — a field Select + an asc/desc direction toggle,
// mirroring ViewToggle.vue's shape (small, presentational, no fetch/store
// logic of its own). Meant to be reused by any list that supports server-
// side sorting (Teams today, Projects later) — the parent owns the actual
// refetch, this component just emits the new field/order.
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { ArrowUpIcon, ArrowDownIcon } from "@lucide/vue";

const props = defineProps<{
  field: string;
  order: "asc" | "desc";
  options: { value: string; label: string }[];
}>();

const emit = defineEmits<{
  "update:field": [field: string];
  "update:order": [order: "asc" | "desc"];
  change: [];
}>();

function handleFieldChange(value: unknown) {
  if (typeof value !== "string" || value === props.field) return;
  emit("update:field", value);
  emit("change");
}

function toggleOrder() {
  emit("update:order", props.order === "asc" ? "desc" : "asc");
  emit("change");
}
</script>

<template>
  <div class="flex items-center gap-2">
    <Select :model-value="field" @update:model-value="handleFieldChange">
      <SelectTrigger class="w-40" size="sm">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem v-for="opt in options" :key="opt.value" :value="opt.value">
          {{ opt.label }}
        </SelectItem>
      </SelectContent>
    </Select>
    <button
      type="button"
      class="rounded-md border p-1.5 text-muted-foreground hover:bg-accent"
      :aria-label="order === 'asc' ? 'Sort ascending' : 'Sort descending'"
      @click="toggleOrder"
    >
      <ArrowUpIcon v-if="order === 'asc'" class="size-4" />
      <ArrowDownIcon v-else class="size-4" />
    </button>
  </div>
</template>
