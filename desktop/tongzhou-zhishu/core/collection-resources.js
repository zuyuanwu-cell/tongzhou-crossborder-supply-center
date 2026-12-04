"use strict";

const os = require("node:os");

function cpuCounters() {
  let total = 0;
  let idle = 0;
  for (const { times } of os.cpus()) {
    total += times.user + times.nice + times.sys + times.idle + times.irq;
    idle += times.idle;
  }
  return { total, idle };
}

// Read OS counters in-process, without spawning a monitor or logging every sample.
function sampleCollectionResources({ intervalMs = 5000, readCpu = cpuCounters, readMemory = () => 100 * (1 - os.freemem() / os.totalmem()) } = {}) {
  let previous = readCpu();
  let peakMemory = readMemory();
  const histogram = new Array(101).fill(0);
  let samples = 0;
  let cpuSum = 0;
  let peakCpu = 0;
  let highCpuSamples = 0;
  let consecutiveHighLoad = 0;
  const timer = setInterval(() => {
    const current = readCpu();
    const total = current.total - previous.total;
    const idle = current.idle - previous.idle;
    previous = current;
    const currentMemory = readMemory();
    peakMemory = Math.max(peakMemory, currentMemory);
    if (total <= 0 || idle < 0) return;
    const cpu = Math.round(100 * Math.max(0, 1 - idle / total));
    histogram[cpu] += 1;
    samples += 1;
    cpuSum += cpu;
    peakCpu = Math.max(peakCpu, cpu);
    if (cpu >= 90) highCpuSamples += 1;
    consecutiveHighLoad = cpu >= 90 || currentMemory >= 85 ? consecutiveHighLoad + 1 : 0;
  }, intervalMs);
  timer.unref();
  return {
    isUnderPressure: () => consecutiveHighLoad >= 3,
    stop() {
      clearInterval(timer);
      if (!samples) return null;
      let cumulative = 0;
      const p95 = Math.ceil(0.95 * samples);
      const p95Cpu = histogram.findIndex((count) => {
        cumulative += count;
        return cumulative >= p95;
      });
      return { samples, highCpuSamples, averageCpu: Math.round(cpuSum / samples), p95Cpu, peakCpu, peakMemory: Math.round(peakMemory) };
    },
  };
}

module.exports = { sampleCollectionResources };
