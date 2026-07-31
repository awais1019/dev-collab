<script setup lang="ts">
import { computed } from "vue";
import { Bar } from "vue-chartjs";
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
} from "chart.js";
import type { TAnalyticsResponse } from "@dev-collab/shared";
import {
  getAxisOptions,
  getCssVar,
  getTooltipOptions,
  lerpColor,
} from "../lib/chartTheme.js";

ChartJS.register(
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
);

const props = defineProps<{
  priorityCounts: TAnalyticsResponse["taskCountByPriority"];
}>();

const hasData = computed(() =>
  props.priorityCounts.every((p) => p.count === 0),
);

// priorityCounts is always exactly 5 entries, priorities 1-5 in order
// (server-side 0-filled) — index i maps directly to priority i+1, so
// i/4 gives an even 0/0.25/0.5/0.75/1 ramp from muted (priority 1) to the
// danger/overdue red token (priority 5).
const chartData = computed(() => ({
  labels: props.priorityCounts.map((p) => `Priority ${p.priority}`),
  datasets: [
    {
      label: "Tasks",
      data: props.priorityCounts.map((p) => p.count),
      backgroundColor: props.priorityCounts.map((_, i) =>
        lerpColor(
          getCssVar("--muted-foreground"),
          getCssVar("--status-overdue"),
          i / 4,
        ),
      ),
    },
  ],
}));

const chartOptions = computed(() => ({
  indexAxis: "y" as const,
  responsive: true,
  plugins: {
    legend: { display: false },
    tooltip: getTooltipOptions(),
  },
  scales: {
    x: {
      ...getAxisOptions(),
      beginAtZero: true,
      ticks: { stepSize: 1, color: getCssVar("--muted-foreground") },
    },
    y: getAxisOptions(),
  },
}));
</script>

<template>
  <p v-if="hasData" class="py-8 text-center text-sm text-muted-foreground">
    No task data yet
  </p>
  <Bar v-else :data="chartData" :options="chartOptions" />
</template>
