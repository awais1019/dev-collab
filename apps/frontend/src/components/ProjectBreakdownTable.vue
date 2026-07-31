<script setup lang="ts">
import type { TAnalyticsResponse } from "@dev-collab/shared";
import { ScrollArea } from "./ui/scroll-area";
import { Progress } from "./ui/progress";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "./ui/table";

defineProps<{
  projects: TAnalyticsResponse["projectBreakdown"];
}>();

function completionPercentValue(
  taskCount: number,
  completedCount: number,
): number {
  if (taskCount === 0) return 0;
  return Math.round((completedCount / taskCount) * 100);
}
</script>

<template>
  <ScrollArea class="max-h-80">
    <Table>
      <TableHeader>
        <TableRow class="sticky top-0 z-10 bg-card">
          <TableHead>Project</TableHead>
          <TableHead>Tasks</TableHead>
          <TableHead>Completed</TableHead>
          <TableHead>% Complete</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow v-for="project in projects" :key="project.projectId">
          <TableCell>{{ project.projectTitle }}</TableCell>
          <TableCell>{{ project.taskCount }}</TableCell>
          <TableCell>{{ project.completedCount }}</TableCell>
          <TableCell>
            <div class="flex items-center gap-2">
              <Progress
                :model-value="
                  completionPercentValue(
                    project.taskCount,
                    project.completedCount,
                  )
                "
                class="h-2 w-20"
              />
              <span class="text-xs text-muted-foreground">
                {{
                  completionPercentValue(
                    project.taskCount,
                    project.completedCount,
                  )
                }}%
              </span>
            </div>
          </TableCell>
        </TableRow>
        <TableRow v-if="projects.length === 0">
          <TableCell colspan="4" class="py-3 text-center text-muted-foreground">
            No projects yet.
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </ScrollArea>
</template>
