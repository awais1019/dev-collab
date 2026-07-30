<script setup lang="ts">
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
defineProps<{
  open: boolean;
  title?: string;
  description: string;
  confirmText?: string;
}>();

const emit = defineEmits<{
  "update:open": [boolean];
  confirm: [];
}>();
</script>

<template>
  <AlertDialog :open="open" @update:open="(v) => emit('update:open', v)">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{{ title ?? "Are you sure?" }}</AlertDialogTitle>
        <AlertDialogDescription>{{ description }}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction
          :class="buttonVariants({ variant: 'destructive' })"
          @click="emit('confirm')"
        >
          {{ confirmText ?? "Delete" }}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
