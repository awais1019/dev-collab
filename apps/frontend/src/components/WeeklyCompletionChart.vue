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

const chartData = computed(() => ({
  labels: props.weeks.map((w) => weekLabel(w.weekStart)),
  datasets: [
    {
      label: "Tasks completed",
      data: props.weeks.map((w) => w.count),
      borderColor: "#3b82f6",
      backgroundColor: "#3b82f6",
      tension: 0.2,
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
  <Line :data="chartData" :options="chartOptions" />
</template>
