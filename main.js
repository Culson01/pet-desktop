import { app, BrowserWindow, globalShortcut, ipcMain, Menu, screen } from "electron";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Lunar } from "lunar-javascript";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WINDOW_WIDTH = 320;
const WINDOW_HEIGHT = 330;

app.commandLine.appendSwitch("disable-logging");
app.commandLine.appendSwitch("log-level", "3");

let win;
let passthrough = true;
let alwaysOnTop = true;
let lastWindowPosition = null;
let petBounds = null;
let passthroughActive = false;
let isQuitting = false;
let isDragging = false;
let lastDesktopKeepAliveAt = 0;

function pointInPetBounds(point) {
  if (!petBounds) return false;
  return (
    point.x >= petBounds.x
    && point.x <= petBounds.x + petBounds.width
    && point.y >= petBounds.y
    && point.y <= petBounds.y + petBounds.height
  );
}

function applyMousePassthrough() {
  if (!win) return;
  const shouldIgnore = passthrough && !isDragging && !pointInPetBounds(screen.getCursorScreenPoint());
  if (passthroughActive === shouldIgnore) return;
  passthroughActive = shouldIgnore;
  win.setIgnoreMouseEvents(shouldIgnore, { forward: true });
}

function windowHandleDecimal() {
  const handle = win?.getNativeWindowHandle();
  if (!handle) return "";
  return handle.readBigUInt64LE(0).toString();
}

function setDesktopParent(attach) {
  const hwnd = windowHandleDecimal();
  if (!hwnd) return;
  const script = `
$code = @"
using System;
using System.Runtime.InteropServices;
public static class WinApi {
  [DllImport("user32.dll", SetLastError=true)] public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);
  [DllImport("user32.dll", SetLastError=true)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr childAfter, string className, string windowName);
  [DllImport("user32.dll", SetLastError=true)] public static extern IntPtr SetParent(IntPtr hWndChild, IntPtr hWndNewParent);
  [DllImport("user32.dll", SetLastError=true)] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll", SetLastError=true)] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint flags);
  [DllImport("user32.dll", SetLastError=true)] public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, UIntPtr wParam, IntPtr lParam, uint flags, uint timeout, out UIntPtr result);
}
"@
Add-Type $code -ErrorAction SilentlyContinue
$hwnd = [IntPtr]::new([Int64]$args[0])
$attach = $args[1] -eq "attach"
  if ($attach) {
  $progman = [WinApi]::FindWindow("Progman", $null)
  $result = [UIntPtr]::Zero
  [void][WinApi]::SendMessageTimeout($progman, 0x052C, [UIntPtr]::Zero, [IntPtr]::Zero, 0, 1000, [ref]$result)
  $target = [IntPtr]::Zero
  $worker = [IntPtr]::Zero
  do {
    $worker = [WinApi]::FindWindowEx([IntPtr]::Zero, $worker, "WorkerW", $null)
    if ($worker -eq [IntPtr]::Zero) { break }
    $view = [WinApi]::FindWindowEx($worker, [IntPtr]::Zero, "SHELLDLL_DefView", $null)
    if ($view -ne [IntPtr]::Zero) {
      $target = [WinApi]::FindWindowEx([IntPtr]::Zero, $worker, "WorkerW", $null)
      break
    }
  } while ($true)
  if ($target -eq [IntPtr]::Zero) { $target = $progman }
  [void][WinApi]::SetParent($hwnd, $target)
} else {
  [void][WinApi]::SetParent($hwnd, [IntPtr]::Zero)
}
[void][WinApi]::ShowWindow($hwnd, 4)
[void][WinApi]::SetWindowPos($hwnd, [IntPtr]::Zero, 0, 0, 0, 0, 0x0001 -bor 0x0002 -bor 0x0010 -bor 0x0040)
`;
  try {
    execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script, hwnd, attach ? "attach" : "detach"], {
      windowsHide: true,
      stdio: "ignore",
      timeout: 2500
    });
  } catch {
    // Desktop parenting is best-effort; normal window behavior still works.
  }
}

function setPassthrough(enabled) {
  passthrough = enabled;
  if (!win) return;
  passthroughActive = null;
  applyMousePassthrough();
}

function setTopMost(enabled) {
  alwaysOnTop = enabled;
  if (!win) return;
  setDesktopParent(!enabled);
  win.setAlwaysOnTop(false);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  if (enabled) {
    win.setAlwaysOnTop(true, "screen-saver");
  }
  win.showInactive();
  if (!enabled) setTimeout(() => setDesktopParent(true), 250);
}

function sendMenuCommand(command) {
  win?.webContents.send("context-menu-command", command);
}

function showPetContextMenu(state = {}) {
  if (!win) return;
  passthroughActive = false;
  win.setIgnoreMouseEvents(false);
  win.setFocusable(true);
  win.focus();

  const address = state.address || "\u8001\u7239";
  const addressMode = state.addressMode || "dad";
  const petSize = state.petSize || 220;
  const template = [
    { label: state.paused ? "\u7ee7\u7eed\u52a8\u4f5c" : "\u6682\u505c\u52a8\u4f5c", click: () => sendMenuCommand("togglePause") },
    { label: "\u56de\u5230\u53f3\u4e0b\u89d2", click: () => sendMenuCommand("returnHome") },
    { label: state.passthroughOnly ? "\u5173\u95ed\u9f20\u6807\u7a7f\u900f" : "\u5f00\u542f\u9f20\u6807\u7a7f\u900f", click: () => sendMenuCommand("togglePassthrough") },
    { type: "separator" },
    { label: "\u6478\u6478\u4e5d\u4e5d", click: () => sendMenuCommand("happyJump") },
    { label: "\u73a9\u7403", click: () => sendMenuCommand("toy") },
    { label: "\u7761\u4e00\u4f1a\u513f", click: () => sendMenuCommand("sleep") },
    {
      label: "\u5927\u5c0f",
      submenu: [
        { label: "\u5c0f", type: "radio", checked: petSize === 190, click: () => sendMenuCommand("sizeSmall") },
        { label: "\u4e2d", type: "radio", checked: petSize === 220, click: () => sendMenuCommand("sizeMedium") },
        { label: "\u5927", type: "radio", checked: petSize === 250, click: () => sendMenuCommand("sizeLarge") }
      ]
    },
    {
      label: "\u63d0\u9192",
      submenu: [
        { label: "\u4e45\u5750\u63d0\u9192", type: "checkbox", checked: state.sedentaryReminder !== false, click: () => sendMenuCommand("toggleSedentaryReminder") },
        { label: "\u559d\u6c34\u63d0\u9192", type: "checkbox", checked: state.waterReminder !== false, click: () => sendMenuCommand("toggleWaterReminder") }
      ]
    },
    {
      label: `\u79f0\u547c\uff1a${address}`,
      submenu: [
        { label: "\u8001\u7239", type: "radio", checked: addressMode === "dad", click: () => sendMenuCommand("addressDad") },
        { label: "\u8001\u5988", type: "radio", checked: addressMode === "mom", click: () => sendMenuCommand("addressMom") },
        { label: "\u81ea\u5b9a\u4e49...", type: "radio", checked: addressMode === "custom", click: () => sendMenuCommand("addressCustom") }
      ]
    },
    { type: "separator" },
    { label: "\u91cd\u65b0\u52a0\u8f7d", click: () => win?.reload() },
    {
      label: "\u9000\u51fa\u684c\u5ba0",
      click: () => {
        isQuitting = true;
        globalShortcut.unregisterAll();
        app.exit(0);
      }
    }
  ];
  Menu.buildFromTemplate(template).popup({
    window: win,
    callback: () => {
      win?.setFocusable(false);
      passthroughActive = null;
      applyMousePassthrough();
    }
  });
}

function createWindow() {
  const display = screen.getPrimaryDisplay();
  const work = display.workArea;

  win = new BrowserWindow({
    x: work.x + work.width - WINDOW_WIDTH - 28,
    y: work.y + work.height - WINDOW_HEIGHT - 18,
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  setTopMost(true);
  win.loadFile(path.join(__dirname, "index.html"));
  setPassthrough(true);

  win.on("minimize", (event) => {
    if (isQuitting) return;
    event.preventDefault();
    win.restore();
    win.showInactive();
  });
  win.on("hide", () => {
    if (isQuitting) return;
    if (win.isMinimized()) win.restore();
    win.showInactive();
  });
  setInterval(applyMousePassthrough, 80);
  setInterval(() => {
    if (isQuitting || !win) return;
    const now = Date.now();
    if (!alwaysOnTop && now - lastDesktopKeepAliveAt > 2500) {
      lastDesktopKeepAliveAt = now;
      setDesktopParent(true);
      win.showInactive();
    }
    if (win.isMinimized() || !win.isVisible()) {
      if (win.isMinimized()) win.restore();
      win.showInactive();
    }
  }, 250);
}

app.whenReady().then(() => {
  app.setLoginItemSettings({
    openAtLogin: true,
    path: process.execPath,
    args: app.isPackaged ? [] : [path.join(__dirname, "main.js")]
  });

  createWindow();

  globalShortcut.register("CommandOrControl+Alt+P", () => {
    setPassthrough(!passthrough);
    win?.webContents.send("passthrough-mode", passthrough);
  });

  globalShortcut.register("CommandOrControl+Alt+R", () => {
    win?.reload();
  });
});

ipcMain.handle("get-display-work-area", () => {
  const work = screen.getPrimaryDisplay().workArea;
  return { x: work.x, y: work.y, width: work.width, height: work.height };
});

ipcMain.handle("get-cursor-position", () => {
  const point = screen.getCursorScreenPoint();
  return { x: point.x, y: point.y };
});

ipcMain.handle("show-context-menu", (_event, state) => {
  showPetContextMenu(state);
});

ipcMain.handle("set-passthrough-mode", (_event, enabled) => {
  setPassthrough(Boolean(enabled));
  win?.webContents.send("passthrough-mode", passthrough);
  return passthrough;
});

ipcMain.handle("set-always-on-top", (_event, enabled) => {
  setTopMost(Boolean(enabled));
  return alwaysOnTop;
});

ipcMain.handle("set-input-mode", (_event, enabled) => {
  if (!win) return false;
  win.setFocusable(Boolean(enabled));
  if (enabled) win.focus();
  return Boolean(enabled);
});

ipcMain.handle("reload-window", () => {
  win?.reload();
});

ipcMain.handle("quit-app", () => {
  isQuitting = true;
  globalShortcut.unregisterAll();
  app.exit(0);
});

ipcMain.handle("set-window-position", (_event, position) => {
  if (!win) return;
  const next = {
    x: Math.round(position.x),
    y: Math.round(position.y)
  };
  if (lastWindowPosition?.x === next.x && lastWindowPosition?.y === next.y) return;
  lastWindowPosition = next;
  win.setPosition(next.x, next.y, false);
  applyMousePassthrough();
});

ipcMain.handle("set-hit-test", () => {});
ipcMain.handle("set-pet-bounds", (_event, bounds) => {
  petBounds = bounds
    ? {
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        width: Math.round(bounds.width),
        height: Math.round(bounds.height)
      }
    : null;
  applyMousePassthrough();
});
ipcMain.handle("set-dragging", (_event, dragging) => {
  isDragging = Boolean(dragging);
  passthroughActive = null;
  applyMousePassthrough();
});

ipcMain.handle("festival-today", () => {
  const now = new Date();
  const solarKey = `${now.getMonth() + 1}-${now.getDate()}`;
  const solarFestivals = {
    "1-1": "\u5143\u65e6\u5feb\u4e50",
    "3-8": "\u5973\u795e\u8282\u5feb\u4e50",
    "5-1": "\u52b3\u52a8\u8282\u5feb\u4e50",
    "6-1": "\u513f\u7ae5\u8282\u5feb\u4e50",
    "10-1": "\u56fd\u5e86\u5feb\u4e50"
  };

  if (solarFestivals[solarKey]) return solarFestivals[solarKey];

  const lunar = Lunar.fromDate(now);
  const lunarKey = `${lunar.getMonth()}-${lunar.getDay()}`;
  const lunarFestivals = {
    "1-1": "\u6625\u8282\u5feb\u4e50",
    "1-15": "\u5143\u5bb5\u5feb\u4e50",
    "5-5": "\u7aef\u5348\u5b89\u5eb7",
    "7-7": "\u4e03\u5915\u5feb\u4e50",
    "8-15": "\u4e2d\u79cb\u5feb\u4e50",
    "9-9": "\u91cd\u9633\u5b89\u5eb7",
    "12-8": "\u814a\u516b\u5feb\u4e50"
  };

  return lunarFestivals[lunarKey] ?? "";
});

app.on("window-all-closed", (event) => {
  event.preventDefault();
});

app.on("before-quit", () => {
  isQuitting = true;
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});
