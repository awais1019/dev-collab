<script setup lang="ts">
import { computed } from "vue";
import { Line } from "vue-chartjs";
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
} from "chart.js";
import type { TAnalyticsResponse } from "@dev-collab/shared";
import {
  getAxisOptions,
  getCssVar,
  getTooltipOptions,
  hexToRgba,
} from "../lib/chartTheme.js";

ChartJS.register(
  Title,
  Tooltip,
  Legend,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
);

const props = defineProps<{
  weeks: TAnalyticsResponse["completedPerWeek"];
}>();

// short "Mon D" label per week bucket — full ISO date is available in the
// tooltip via Chart.js's default label callback, no need to duplicate it here.
function weekLabel(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

const hasData = computed(() => props.weeks.every((w) => w.count === 0));

const chartData = computed(() => ({
  labels: props.weeks.map((w) => weekLabel(w.weekStart)),
  datasets: [
    {
      label: "Tasks completed",
      data: props.weeks.map((w) => w.count),
      borderColor: getCssVar("--primary"),
      backgroundColor: hexToRgba(getCssVar("--primary"), 0.15),
      fill: true,
      tension: 0.2,
    },
  ],
}));

const chartOptions = computed(() => ({
  responsive: true,
  plugins: {
    legend: { display: false },
    tooltip: getTooltipOptions(),
  },
  scales: {
    x: getAxisOptions(),
    y: {
      ...getAxisOptions(),
      beginAtZero: true,
      ticks: { stepSize: 1, color: getCssVar("--muted-foreground") },
    },
  },
}));
</script>

<template>
  <p v-if="hasData" class="py-8 text-center text-sm text-muted-foreground">
    No task data yet
  </p>
  <Line v-else :data="chartData" :options="chartOptions" />
</template>
