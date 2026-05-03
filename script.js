const body = document.body;
const timerFace = document.getElementById("timerFace");
const progressRing = document.getElementById("progressRing");
const timerText = document.getElementById("timerText");
const currentClock = document.getElementById("currentClock");
const drillsButton = document.getElementById("drillsButton");
const roundsButton = document.getElementById("roundsButton");
const settingsButton = document.getElementById("settingsButton");
const fullscreenButton = document.getElementById("fullscreenButton");
const settingsDialog = document.getElementById("settingsDialog");
const settingsForm = document.getElementById("settingsForm");
const closeSettingsButton = document.getElementById("closeSettingsButton");
const cancelSettingsButton = document.getElementById("cancelSettingsButton");
const roundsInput = document.getElementById("roundsInput");
const workMinutesInput = document.getElementById("workMinutesInput");
const workSecondsInput = document.getElementById("workSecondsInput");
const restMinutesInput = document.getElementById("restMinutesInput");
const restSecondsInput = document.getElementById("restSecondsInput");
const loopInput = document.getElementById("loopInput");

const radius = 108;
const circumference = 2 * Math.PI * radius;
progressRing.style.strokeDasharray = `${circumference}`;

const presets = {
  drills: {
    name: "2 Minute Drills",
    rounds: 999,
    workSeconds: 120,
    restSeconds: 120,
    loop: true,
    infiniteLabel: true,
    partnerSwitch: true,
  },
  rounds: {
    name: "Rounds",
    rounds: 7,
    workSeconds: 300,
    restSeconds: 60,
    loop: false,
  },
};

let config = { ...presets.rounds };
let phase = "idle";
let round = 1;
let remainingMs = config.workSeconds * 1000;
let phaseDurationMs = config.workSeconds * 1000;
let running = false;
let lastTick = null;
let rafId = null;
let audioContext = null;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function formatTime(ms) {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function durationLabel(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins && secs) return `${mins}:${String(secs).padStart(2, "0")}`;
  if (mins) return `${mins}:00`;
  return `0:${String(secs).padStart(2, "0")}`;
}

function setActivePreset(button) {
  [drillsButton, roundsButton].forEach((item) => item.classList.remove("active"));
  if (button) button.classList.add("active");
}

function beep(count = 1, frequency = 740) {
  audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
  const now = audioContext.currentTime;
  for (let i = 0; i < count; i += 1) {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.frequency.value = frequency;
    oscillator.type = "square";
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    const start = now + i * 0.18;
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
    oscillator.start(start);
    oscillator.stop(start + 0.14);
  }
}

function applyBodyState() {
  body.classList.remove("state-idle", "state-active", "state-rest", "state-complete");
  if (phase === "active") body.classList.add("state-active");
  else if (phase === "rest") body.classList.add("state-rest");
  else if (phase === "complete") body.classList.add("state-complete");
  else body.classList.add("state-idle");
}

function updateProgress() {
  const elapsed = phaseDurationMs > 0 ? 1 - remainingMs / phaseDurationMs : 0;
  const progress = clamp(elapsed, 0, 1);
  progressRing.style.strokeDashoffset = `${circumference * (1 - progress)}`;
  timerFace.style.setProperty("--progress", `${progress * 360}deg`);
}

function render() {
  applyBodyState();
  updateProgress();
  timerText.textContent = formatTime(remainingMs);
}

function updateClock() {
  currentClock.textContent = new Intl.DateTimeFormat([], {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date());
}

function stopLoop() {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = null;
  lastTick = null;
}

function pauseTimer() {
  running = false;
  stopLoop();
  render();
}

function completeTimer() {
  phase = "complete";
  running = false;
  remainingMs = 0;
  phaseDurationMs = config.workSeconds * 1000;
  stopLoop();
  beep(3, 520);
  render();
}

function startPhase(nextPhase, shouldBeep = true) {
  phase = nextPhase;
  phaseDurationMs = (nextPhase === "active" ? config.workSeconds : config.restSeconds) * 1000;
  remainingMs = phaseDurationMs;
  if (shouldBeep) beep(nextPhase === "active" ? 2 : 1, nextPhase === "active" ? 880 : 520);
  render();
}

function advancePhase() {
  if (phase === "idle") {
    startPhase("active");
    return;
  }

  if (phase === "active") {
    if (config.restSeconds > 0) {
      startPhase("rest");
    } else if (round < config.rounds || config.loop) {
      round = round < config.rounds ? round + 1 : 1;
      startPhase("active");
    } else {
      completeTimer();
    }
    return;
  }

  if (phase === "rest") {
    if (round < config.rounds) {
      round += 1;
      startPhase("active");
    } else if (config.loop) {
      round = 1;
      startPhase("active");
    } else {
      completeTimer();
    }
    return;
  }

  resetTimer();
}

function tick(timestamp) {
  if (!lastTick) lastTick = timestamp;
  const delta = timestamp - lastTick;
  lastTick = timestamp;
  remainingMs -= delta;

  if (remainingMs <= 0) {
    advancePhase();
    lastTick = timestamp;
  } else {
    render();
  }

  if (running) rafId = requestAnimationFrame(tick);
}

function startTimer() {
  if (phase === "complete") resetTimer(false);
  if (phase === "idle") startPhase("active");
  running = true;
  lastTick = null;
  stopLoop();
  rafId = requestAnimationFrame(tick);
  render();
}

function toggleTimer() {
  if (running) pauseTimer();
  else startTimer();
}

function resetTimer(shouldRender = true) {
  running = false;
  stopLoop();
  phase = "idle";
  round = 1;
  phaseDurationMs = config.workSeconds * 1000;
  remainingMs = phaseDurationMs;
  if (shouldRender) render();
}

function skipPhase() {
  const wasRunning = running;
  if (!running) stopLoop();
  advancePhase();
  if (wasRunning && phase !== "complete") {
    running = true;
    lastTick = null;
    stopLoop();
    rafId = requestAnimationFrame(tick);
  }
  render();
}

function applyPreset(nextConfig, button) {
  config = { ...nextConfig };
  setActivePreset(button);
  syncSettingsInputs();
  resetTimer();
}

function syncSettingsInputs() {
  roundsInput.value = config.infiniteLabel ? 7 : config.rounds;
  workMinutesInput.value = Math.floor(config.workSeconds / 60);
  workSecondsInput.value = config.workSeconds % 60;
  restMinutesInput.value = Math.floor(config.restSeconds / 60);
  restSecondsInput.value = config.restSeconds % 60;
  loopInput.checked = config.loop;
}

function readSettingsConfig() {
  const rounds = clamp(Number(roundsInput.value) || 1, 1, 99);
  const workSeconds = clamp((Number(workMinutesInput.value) || 0) * 60 + (Number(workSecondsInput.value) || 0), 1, 30 * 60);
  const restSeconds = clamp((Number(restMinutesInput.value) || 0) * 60 + (Number(restSecondsInput.value) || 0), 0, 15 * 60);

  return {
    name: "Custom",
    rounds,
    workSeconds,
    restSeconds,
    loop: loopInput.checked,
    infiniteLabel: false,
  };
}

timerFace.addEventListener("click", toggleTimer);

drillsButton.addEventListener("click", () => applyPreset(presets.drills, drillsButton));
roundsButton.addEventListener("click", () => applyPreset(presets.rounds, roundsButton));

settingsButton.addEventListener("click", () => {
  syncSettingsInputs();
  settingsDialog.showModal();
});

closeSettingsButton.addEventListener("click", () => settingsDialog.close());
cancelSettingsButton.addEventListener("click", () => settingsDialog.close());

settingsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  config = readSettingsConfig();
  setActivePreset(null);
  settingsDialog.close();
  resetTimer();
});

fullscreenButton.addEventListener("click", async () => {
  if (document.fullscreenElement) {
    await document.exitFullscreen();
  } else {
    await document.documentElement.requestFullscreen();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    toggleTimer();
  }
  if (event.key.toLowerCase() === "r") resetTimer();
  if (event.key.toLowerCase() === "s") skipPhase();
});

syncSettingsInputs();
updateClock();
setInterval(updateClock, 1000);
render();
