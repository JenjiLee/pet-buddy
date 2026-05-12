const statusBubble = document.getElementById("statusBubble");
const bubbleMessage = document.getElementById("bubbleMessage");
const focusTime = document.getElementById("focusTime");
const focusProgress = document.getElementById("focusProgress");
const focusProgressFill = document.getElementById("focusProgressFill");
const petButton = document.getElementById("petButton");
const petSprite = document.getElementById("petSprite");
const effectText = document.getElementById("effectText");

const AUTO_ACTION_INTERVAL_MS = 2 * 60 * 1000;
const QUICK_PREVIEW_INTERVAL_MS = 18 * 1000;
const DOUBLE_CLICK_DELAY_MS = 260;
const LONG_PRESS_DELAY_MS = 720;

const spriteMap = {
  idle: "../assets/pet/idle.png",
  blink: "../assets/pet/blink.png",
  sleep: "../assets/pet/sleep.png",
  jump: "../assets/pet/jump.png",
  pet: "../assets/pet/pet.png",
  feed: "../assets/pet/eat.png",
  focus: "../assets/pet/focus.png",
  celebrate: "../assets/pet/celebrate.png"
};

const actionMessages = {
  idle: ["我在这儿。", "今天也一起待着吧。", "悄悄陪你一会儿。"],
  blink: ["嗯？", "看到你啦。", "刚刚发了下呆。"],
  sleep: ["我小睡一下。", "困困，但还在陪你。", "安静模式启动。"],
  jump: ["嘿！", "精神了一点。", "动一动，继续陪你。"],
  pet: ["摸摸收到。", "叶子都开心了。", "再摸一下也可以。"],
  feed: ["好吃。", "谢谢投喂。", "亲密值偷偷涨了。"],
  focus: ["我陪你专注。", "这段时间我会安静。", "一起守住这 25 分钟。"],
  celebrate: ["完成啦！", "刚刚那段很棒。", "我都看见了。"]
};

const stageLines = {
  初见: "我还在认识你。",
  熟悉: "我开始习惯你啦。",
  亲近: "我会主动等你。",
  默契: "你一靠近我就知道。"
};

let state;
let autoTimer = null;
let focusTimer = null;
let focusSeconds = 0;
let focusTotalSeconds = 0;
let dragging = false;
let moved = false;
let lastPointer = null;
let bubbleTimer = null;
let interactionSeq = 0;
let clickTimer = null;
let longPressTimer = null;
let longPressTriggered = false;
let pendingUpdate = null;

function pick(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function say(text, options = {}) {
  bubbleMessage.textContent = text;
  statusBubble.classList.add("show");
  if (bubbleTimer) window.clearTimeout(bubbleTimer);
  if (options.sticky) return;
  bubbleTimer = window.setTimeout(() => {
    statusBubble.classList.remove("show");
  }, 4200);
}

function formatFocusTime(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const restSeconds = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${restSeconds}`;
}

function setFocusProgress(visible) {
  focusTime.classList.toggle("hidden", !visible);
  focusProgress.classList.toggle("hidden", !visible);
  statusBubble.classList.toggle("focus-mode", visible);

  if (!visible) {
    focusProgressFill.style.width = "0%";
    return;
  }

  const elapsedSeconds = Math.max(0, focusTotalSeconds - focusSeconds);
  const percent = focusTotalSeconds ? (elapsedSeconds / focusTotalSeconds) * 100 : 0;
  focusTime.textContent = formatFocusTime(Math.max(0, focusSeconds));
  focusProgressFill.style.width = `${Math.min(100, Math.max(0, percent))}%`;
}

function showEffect(text) {
  effectText.textContent = text;
  effectText.classList.remove("hidden");
  effectText.style.animation = "none";
  void effectText.offsetWidth;
  effectText.style.animation = "";
  window.setTimeout(() => effectText.classList.add("hidden"), 1200);
}

function setAction(action) {
  petButton.className = `pet-button ${action === "feed" ? "feed" : action}`;
  petSprite.src = spriteMap[action] || spriteMap.idle;
}

async function persist(nextState = state) {
  state = await window.petAPI.saveState(nextState);
}

async function addAffection(amount, memory) {
  state.affection = Math.min(160, state.affection + amount);
  state.totalInteractions += 1;
  state.todayMemory = memory;
  await persist();
}

function scheduleAutoActions(interval = AUTO_ACTION_INTERVAL_MS) {
  if (autoTimer) window.clearInterval(autoTimer);
  autoTimer = window.setInterval(() => {
    if (focusTimer) return;
    const action = state.doNotDisturb ? "sleep" : pick(["blink", "jump", "sleep", "idle"]);
    setAction(action);
    say(pick(actionMessages[action]));
    window.setTimeout(() => {
      if (!focusTimer) setAction("idle");
    }, 1800);
  }, interval);
}

function stopFocus() {
  if (focusTimer) {
    window.clearInterval(focusTimer);
    focusTimer = null;
  }
  focusSeconds = 0;
  focusTotalSeconds = 0;
  setFocusProgress(false);
  setAction("idle");
}

async function completeFocus() {
  stopFocus();
  state.completedFocusSessions += 1;
  await addAffection(12, "它陪你一起把这段专注守住了。");
  setAction("celebrate");
  say(pick(actionMessages.celebrate));
  showEffect("+12");
  window.setTimeout(() => setAction("idle"), 1800);
}

function startFocus(minutes = 25) {
  stopFocus();
  focusSeconds = minutes * 60;
  focusTotalSeconds = focusSeconds;
  setAction("focus");
  setFocusProgress(true);
  say("我陪你专注。", { sticky: true });
  focusTimer = window.setInterval(() => {
    focusSeconds -= 1;
    setFocusProgress(true);
    if (focusSeconds <= 0) completeFocus();
  }, 1000);
}

async function doPet() {
  const seq = ++interactionSeq;

  if (focusTimer) {
    stopFocus();
    say("先暂停专注。");
    return;
  }

  await addAffection(4, "它把这一下轻轻记成了今天的好事。");
  if (seq !== interactionSeq) return;
  setAction("pet");
  say(`${pick(actionMessages.pet)} ${stageLines[state.stage] || ""}`);
  showEffect("+4");
  window.setTimeout(() => setAction("idle"), 1300);
}

async function doFeed() {
  const seq = ++interactionSeq;

  if (focusTimer) {
    say("专注结束再吃一口。", { sticky: true });
    return;
  }

  await addAffection(7, "这次投喂，让它更愿意围着你转。");
  if (seq !== interactionSeq) return;
  setAction("feed");
  say(pick(actionMessages.feed));
  showEffect("+7");
  window.setTimeout(() => setAction("idle"), 1500);
}

function toggleFocus() {
  interactionSeq += 1;

  if (focusTimer) {
    stopFocus();
    say("好，先休息一下。");
    return;
  }

  startFocus(state.focusMinutes || 25);
}

function queueSingleClick() {
  if (pendingUpdate) {
    const update = pendingUpdate;
    pendingUpdate = null;
    window.petAPI.openUpdate(update.downloadUrl);
    say("我带你去下载新版。");
    return;
  }

  if (clickTimer) {
    window.clearTimeout(clickTimer);
    clickTimer = null;
    doFeed();
    return;
  }

  clickTimer = window.setTimeout(() => {
    clickTimer = null;
    doPet();
  }, DOUBLE_CLICK_DELAY_MS);
}

function setupDragging() {
  petButton.addEventListener("pointerdown", (event) => {
    dragging = true;
    moved = false;
    longPressTriggered = false;
    lastPointer = { x: event.screenX, y: event.screenY };
    if (longPressTimer) window.clearTimeout(longPressTimer);
    longPressTimer = window.setTimeout(() => {
      if (!dragging || moved) return;
      longPressTriggered = true;
      if (clickTimer) {
        window.clearTimeout(clickTimer);
        clickTimer = null;
      }
      petButton.classList.add("holding");
      toggleFocus();
    }, LONG_PRESS_DELAY_MS);
  });

  window.addEventListener("pointermove", (event) => {
    if (!dragging || !lastPointer) return;
    const delta = {
      x: event.screenX - lastPointer.x,
      y: event.screenY - lastPointer.y
    };
    if (Math.abs(delta.x) + Math.abs(delta.y) > 2) moved = true;
    if (moved && longPressTimer) {
      window.clearTimeout(longPressTimer);
      longPressTimer = null;
      petButton.classList.remove("holding");
    }
    lastPointer = { x: event.screenX, y: event.screenY };
    window.petAPI.dragWindow(delta);
  });

  window.addEventListener("pointerup", () => {
    dragging = false;
    lastPointer = null;
    if (longPressTimer) {
      window.clearTimeout(longPressTimer);
      longPressTimer = null;
    }
    petButton.classList.remove("holding");
  });
}

async function init() {
  state = await window.petAPI.loadState();
  setAction(state.doNotDisturb ? "sleep" : "idle");
  say(state.doNotDisturb ? "我会安静陪着你。" : pick(actionMessages.idle));
  setupDragging();
  scheduleAutoActions(window.location.search.includes("preview") ? QUICK_PREVIEW_INTERVAL_MS : AUTO_ACTION_INTERVAL_MS);
  window.petAPI.onUpdateAvailable((updateInfo) => {
    pendingUpdate = updateInfo;
    setAction("jump");
    say(`有新版本 ${updateInfo.version} 啦，点我更新。`, { sticky: true });
  });

  petButton.addEventListener("click", () => {
    if (moved || longPressTriggered) return;
    queueSingleClick();
  });
}

init();
