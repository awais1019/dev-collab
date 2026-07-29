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
      backgroundColor: ["#94a3b8", "#3b82f6", "#22c55e"],
    },
  ],
}));

const chartOptions = {
  responsive: true,
  plugins: { legend: { display: false } },
  scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
};
</script>

<template>
  <Bar :data="chartData" :options="chartOptions" />
</template>
