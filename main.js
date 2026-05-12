const { app, BrowserWindow, ipcMain, Menu, Tray, nativeImage, screen, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const https = require("https");
const packageInfo = require("./package.json");

const STATE_PATH = path.join(app.getPath("userData"), "pet-state.json");
const UPDATE_FEED_URL = process.env.PET_UPDATE_URL || packageInfo.petBuddy?.updateFeedUrl || "";
const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

const DEFAULT_STATE = {
  affection: 12,
  totalInteractions: 0,
  stage: "初见",
  unlockedActions: ["呼吸", "眨眼", "蹦跳"],
  focusMinutes: 25,
  doNotDisturb: false,
  todayMemory: "",
  completedFocusSessions: 0,
  lastFedAt: null,
  lastUpdatedAt: null
};

let mainWindow;
let tray;
let isQuitting = false;
let updateTimer;

function ensureStage(affection) {
  if (affection >= 120) return "默契";
  if (affection >= 70) return "亲近";
  if (affection >= 30) return "熟悉";
  return "初见";
}

function deriveUnlockedActions(affection) {
  const actions = ["呼吸", "眨眼", "蹦跳"];
  if (affection >= 30) actions.push("转圈");
  if (affection >= 70) actions.push("庆祝");
  if (affection >= 120) actions.push("贴贴");
  return actions;
}

function compareVersions(left, right) {
  const leftParts = String(left).split(".").map((part) => Number(part) || 0);
  const rightParts = String(right).split(".").map((part) => Number(part) || 0);
  const length = Math.max(leftParts.length, rightParts.length);

  for (let index = 0; index < length; index += 1) {
    const delta = (leftParts[index] || 0) - (rightParts[index] || 0);
    if (delta !== 0) return delta;
  }

  return 0;
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { headers: { "cache-control": "no-cache" } }, (response) => {
      if (response.statusCode < 200 || response.statusCode >= 300) {
        reject(new Error(`Update feed returned ${response.statusCode}`));
        response.resume();
        return;
      }

      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        body += chunk;
      });
      response.on("end", () => {
        try {
          resolve(JSON.parse(body));
        } catch (error) {
          reject(error);
        }
      });
    });

    request.on("error", reject);
    request.setTimeout(6000, () => {
      request.destroy(new Error("Update check timed out"));
    });
  });
}

async function checkForUpdates() {
  if (!UPDATE_FEED_URL || !mainWindow) return;

  try {
    const cacheBreaker = UPDATE_FEED_URL.includes("?") ? "&" : "?";
    const latest = await fetchJson(`${UPDATE_FEED_URL}${cacheBreaker}t=${Date.now()}`);
    if (!latest?.version || !latest?.downloadUrl) return;
    if (compareVersions(latest.version, app.getVersion()) <= 0) return;

    mainWindow.webContents.send("pet:update-available", {
      version: latest.version,
      downloadUrl: latest.downloadUrl,
      notes: latest.notes || ""
    });
  } catch {
    // Update checks should never interrupt the pet.
  }
}

function scheduleUpdateChecks() {
  if (!UPDATE_FEED_URL) return;
  setTimeout(checkForUpdates, 8000);
  updateTimer = setInterval(checkForUpdates, UPDATE_CHECK_INTERVAL_MS);
}

function loadState() {
  try {
    const raw = fs.readFileSync(STATE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    const affection = Number(parsed.affection || DEFAULT_STATE.affection);
    return {
      ...DEFAULT_STATE,
      ...parsed,
      affection,
      stage: ensureStage(affection),
      unlockedActions: deriveUnlockedActions(affection)
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function saveState(nextState) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(
    STATE_PATH,
    JSON.stringify(
      {
        ...nextState,
        lastUpdatedAt: new Date().toISOString()
      },
      null,
      2
    )
  );
}

function createTray() {
  const icon = nativeImage.createFromDataURL(
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WnR0xkAAAAASUVORK5CYII="
  );
  tray = new Tray(icon);
  tray.setToolTip("Pet Buddy");
  const menu = Menu.buildFromTemplate([
    {
      label: "显示桌宠",
      click: () => {
        mainWindow.show();
        mainWindow.focus();
      }
    },
    {
      label: "退出",
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
  tray.setContextMenu(menu);
}

function createWindow() {
  const { workArea } = screen.getPrimaryDisplay();
  mainWindow = new BrowserWindow({
    width: 170,
    height: 190,
    x: workArea.x + workArea.width - 210,
    y: workArea.y + workArea.height - 240,
    transparent: true,
    frame: false,
    resizable: false,
    skipTaskbar: false,
    alwaysOnTop: true,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, "renderer", "index.html"));
}

ipcMain.handle("pet:load-state", () => loadState());

ipcMain.handle("pet:save-state", (_event, nextState) => {
  const sanitized = {
    ...DEFAULT_STATE,
    ...nextState,
    affection: Math.max(0, Math.min(160, Math.round(nextState.affection || 0)))
  };
  sanitized.stage = ensureStage(sanitized.affection);
  sanitized.unlockedActions = deriveUnlockedActions(sanitized.affection);
  saveState(sanitized);
  return sanitized;
});

ipcMain.on("pet:drag-window", (_event, delta) => {
  if (!mainWindow || !delta) return;
  const [x, y] = mainWindow.getPosition();
  mainWindow.setPosition(Math.round(x + delta.x), Math.round(y + delta.y));
});

ipcMain.on("pet:set-ignore-mouse", (_event, ignore) => {
  if (!mainWindow) return;
  mainWindow.setIgnoreMouseEvents(Boolean(ignore), { forward: true });
});

ipcMain.handle("pet:open-update", (_event, downloadUrl) => {
  if (!downloadUrl || !String(downloadUrl).startsWith("https://")) return false;
  shell.openExternal(downloadUrl);
  return true;
});

app.whenReady().then(() => {
  createWindow();
  createTray();
  scheduleUpdateChecks();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", (event) => {
  if (isQuitting) {
    return;
  }
  event.preventDefault();
  if (mainWindow) {
    mainWindow.hide();
  }
});

app.on("before-quit", () => {
  if (updateTimer) clearInterval(updateTimer);
});
