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
} from "../lib/chartTheme.js";

// Chart.js v4 is tree-shakeable — components must be explicitly registered
// before use. .register() is idempotent, so it's safe to call once per
// component module even though multiple chart components import chart.js.
ChartJS.register(
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
);

const props = defineProps<{
  statusCounts: TAnalyticsResponse["taskCountByStatus"];
}>();

const hasData = computed(
  () =>
    props.statusCounts.todo +
      props.statusCounts["in-progress"] +
      props.statusCounts.done ===
    0,
);

const chartData = computed(() => ({
  labels: ["Todo", "In Progress", "Done"],
  datasets: [
    {
      label: "Tasks",
      data: [
        props.statusCounts.todo,
        props.statusCounts["in-progress"],
        props.statusCounts.done,
      ],
      backgroundColor: [
        getCssVar("--status-todo"),
        getCssVar("--status-in-progress"),
        getCssVar("--status-done"),
      ],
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
  <Bar v-else :data="chartData" :options="chartOptions" />
</template>
