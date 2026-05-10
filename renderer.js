/*
 * 渲染进程 — 番茄钟核心计时逻辑
 *
 * 架构：
 *   mode → getTotalSeconds() → remaining（setInterval 每秒递减）
 *   updateDisplay() 同步 UI：文字 + SVG 圆环进度 + 标题
 *   归零时 onComplete() 处理模式切换、提示音、通知、自动下一轮
 */

const CIRCUMFERENCE = 2 * Math.PI * 110; // 半径 110px

const MODE = { WORK: "work", SHORT_BREAK: "shortBreak", LONG_BREAK: "longBreak" };

const MODES = {
  [MODE.WORK]:       { label: "专注工作", minutes: 25, color: "#d4846b" },
  [MODE.SHORT_BREAK]: { label: "短休息", minutes: 5,  color: "#9bb5a3" },
  [MODE.LONG_BREAK]:  { label: "长休息", minutes: 15, color: "#9bb5a3" },
};

let mode = MODE.WORK;
let remaining = MODES.work.minutes * 60;
let interval = null;
let sessionCount = 0;

const getTotalSeconds = () => MODES[mode].minutes * 60;

const timeDisplay = document.getElementById("timeDisplay");
const statusLabel = document.getElementById("statusLabel");
const progress = document.getElementById("progress");
const btnPlay = document.getElementById("btnPlay");
const sessionSpan = document.getElementById("sessionCount");
const tabs = document.querySelectorAll(".tab");

// Web Audio API — 兼容旧版 webkit 前缀
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

/*
 * 播放提示音：振荡器 → 增益节点（指数衰减避免爆音）→ 输出
 */
function playBeep(freq, duration, type = "sine") {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function notify(title, body) {
  if (Notification.permission === "granted") {
    new Notification(title, { body });
  } else if (Notification.permission === "default") {
    Notification.requestPermission().then((p) => {
      if (p === "granted") new Notification(title, { body });
    });
  }
}

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function updateDisplay() {
  const timeStr = formatTime(remaining);
  timeDisplay.textContent = timeStr;
  document.title = `${timeStr} - 番茄钟`;

  const fraction = remaining / getTotalSeconds();
  progress.style.strokeDashoffset = CIRCUMFERENCE * (1 - fraction);

  const color = MODES[mode].color;
  if (progress.style.stroke !== color) {
    progress.style.stroke = color;
  }
}

function switchMode(newMode) {
  mode = newMode;
  remaining = getTotalSeconds();
  statusLabel.textContent = MODES[mode].label;
  tabs.forEach((t) => t.classList.toggle("active", t.dataset.mode === mode));
  updateDisplay();
}

function tick() {
  if (remaining <= 0) {
    clearInterval(interval);
    interval = null;
    onComplete();
    return;
  }
  remaining--;
  updateDisplay();
}

function onComplete() {
  if (mode === MODE.WORK) {
    sessionCount++;
    sessionSpan.textContent = sessionCount;
    playBeep(880, 0.15);                         // A5
    setTimeout(() => playBeep(1100, 0.3), 150);  // C#6
    notify("番茄完成！", "干得好，休息一下吧 🍅");
    switchMode(MODE.SHORT_BREAK);
  } else {
    playBeep(660, 0.15);                         // E5
    setTimeout(() => playBeep(880, 0.2), 150);   // A5
    setTimeout(() => playBeep(1100, 0.3), 300);  // C#6
    notify("休息结束", "准备开始下一个番茄吧！");
    switchMode(MODE.WORK);
  }
  start();
}

function setRunning(running) {
  if (running) {
    btnPlay.textContent = "⏸";
    btnPlay.classList.add("paused");
    statusLabel.textContent = MODES[mode].label;
  } else {
    btnPlay.textContent = "▶";
    btnPlay.classList.remove("paused");
    statusLabel.textContent = "已暂停";
  }
}

function start() {
  if (interval) return;
  if (audioCtx.state === "suspended") audioCtx.resume();
  interval = setInterval(tick, 1000);
  setRunning(true);
}

function pause() {
  clearInterval(interval);
  interval = null;
  setRunning(false);
}

function toggle() {
  if (interval) pause();
  else start();
}

function reset() {
  pause();
  remaining = getTotalSeconds();
  updateDisplay();
  statusLabel.textContent = MODES[mode].label;
}

function skip() {
  pause();
  onComplete();
}

// 事件
btnPlay.addEventListener("click", toggle);
btnReset.addEventListener("click", reset);
btnSkip.addEventListener("click", skip);

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    pause();
    switchMode(tab.dataset.mode);
  });
});

document.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    toggle();
  }
});

// 初始化
progress.style.strokeDasharray = CIRCUMFERENCE;
progress.style.strokeDashoffset = 0;
updateDisplay();
Notification.requestPermission();
