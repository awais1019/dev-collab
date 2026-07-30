<script setup lang="ts">
// generic placeholder for any `ui/table` list — used by every table-shaped
// loading state in the app (Teams List, Team Members, Admin Users/Teams) so
// they all read as the same visual language instead of each view hand-
// rolling its own skeleton shape.
import { Skeleton } from "../ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "../ui/table";

withDefaults(
  defineProps<{
    columns: number;
    rows?: number;
    // first column renders as an avatar-dot + name line, matching rows
    // that show a person (Team Members, Admin Users) — plain text-only
    // bar otherwise.
    avatarFirstCol?: boolean;
  }>(),
  { rows: 5, avatarFirstCol: false },
);
</script>

<template>
  <div class="overflow-hidden rounded-lg border shadow-sm">
    <Table>
      <TableHeader>
        <TableRow class="bg-muted hover:bg-muted">
          <TableCell v-for="col in columns" :key="col" class="h-10"></TableCell>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow v-for="row in rows" :key="row">
          <TableCell v-for="col in columns" :key="col" class="px-4 py-3.5">
            <div
              v-if="avatarFirstCol && col === 1"
              class="flex items-center gap-2.5"
            >
              <Skeleton class="size-7 shrink-0 rounded-full" />
              <Skeleton class="h-4 w-32" />
            </div>
            <Skeleton v-else class="h-4 w-20" />
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </div>
</template>
