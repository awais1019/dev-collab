<script setup lang="ts">
import { ref, watch } from "vue";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { buttonVariants } from "./ui/button";

// small shared wrapper — replaces the 6 window.confirm() call sites across
// this app with a real dialog, same confirm/cancel semantics. Every current
// use case is a destructive action (remove/delete/archive), so the confirm
// button is always styled destructive rather than exposing a variant prop.
const props = defineProps<{
  open: boolean;
  title?: string;
  description: string;
  confirmText?: string;
}>();

const emit = defineEmits<{
  "update:open": [boolean];
  confirm: [];
}>();

// This component just emits 'confirm' and has no promise back from the
// caller's async handler, so it can't know exactly when that handler
// finishes — but every call site already closes the dialog (sets `open`
// to false) as its very first synchronous line before awaiting anything,
// which is what previously made a double-click "safe by accident" rather
// than by design. Disabling on click and resetting whenever the dialog
// re-opens closes that gap without changing any call site's handler shape.
const pending = ref(false);
watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) pending.value = false;
  },
);
function handleConfirm() {
  if (pending.value) return;
  pending.value = true;
  emit("confirm");
}
</script>

<template>
  <AlertDialog :open="open" @update:open="(v) => emit('update:open', v)">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{{ title ?? "Are you sure?" }}</AlertDialogTitle>
        <AlertDialogDescription>{{ description }}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel :disabled="pending">Cancel</AlertDialogCancel>
        <AlertDialogAction
          :class="buttonVariants({ variant: 'destructive' })"
          :disabled="pending"
          @click="handleConfirm"
        >
          {{ confirmText ?? "Delete" }}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
