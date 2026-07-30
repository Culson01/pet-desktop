const stage = document.querySelector("#stage");
const toast = document.querySelector("#toast");

const PET_ID = "jiujiu";
const DEFAULT_PET_SIZE = 220;
const PET_LOCAL_X = 50;
const PET_LOCAL_Y = 76;
const LONG_PRESS_MS = 220;
const DRAG_MOVE_THRESHOLD = 4;
const ELEVATED_RETURN_MS = 120000;
const CURSOR_POLL_MS = 120;
const LOOK_CURSOR_RADIUS = 340;
const CURSOR_BITE_MIN_DISTANCE = 180;
const CURSOR_BITE_MAX_DISTANCE = 860;
const CURSOR_BITE_SPEED = 112;

const phrases = ["\u997f\u997f\uff01", "\u8001\u7239\u770b\u6211", "\u6478\u6478\u6211", "\u5f00\u996d\u6ca1", "Nice!", "\u563f\u563f"];

const actionMeta = {
  idle: { fps: 12, loop: true, canMove: false },
  walk: { fps: 12, loop: true, canMove: true },
  pawScreen: { fps: 12, loop: false, canMove: false },
  yawn: { fps: 12, loop: false, canMove: false },
  stretchStand: { fps: 12, loop: false, canMove: false },
  sleep: { fps: 10, loop: false, canMove: false, holdLast: true, pauseAt: 0.52, pauseMs: 10000 },
  toy: { fps: 12, loop: false, canMove: false },
  groomFace: { fps: 12, loop: false, canMove: false },
  scratchEar: { fps: 12, loop: false, canMove: false },
  happyJump: { fps: 12, loop: false, canMove: false },
  biteCursor: { fps: 12, loop: false, canMove: false },
  dragStruggle: { fps: 12, loop: true, canMove: false },
  lookCursor: { fps: 12, loop: false, canMove: false }
};

const transitionHold = {
  pawScreen: 520,
  yawn: 760,
  stretchStand: 520,
  sleep: 1100,
  toy: 680,
  groomFace: 620,
  scratchEar: 620,
  happyJump: 520,
  biteCursor: 520,
  lookCursor: 520
};

const state = {
  manifest: null,
  workArea: { x: 0, y: 0, width: 1280, height: 720 },
  cursor: null,
  pet: null,
  passthroughOnly: true,
  paused: false,
  randomCursorBite: true,
  cursorLookEnabled: true,
  alwaysOnTop: true,
  address: localStorage.getItem("jiujiu-address") || "\u8001\u7239",
  addressMode: localStorage.getItem("jiujiu-address-mode") || "dad",
  petSize: Number(localStorage.getItem("jiujiu-pet-size")) || DEFAULT_PET_SIZE,
  sedentaryReminder: localStorage.getItem("jiujiu-sedentary-reminder") !== "off",
  waterReminder: localStorage.getItem("jiujiu-water-reminder") !== "off",
  sedentaryTimer: 0,
  waterTimer: 0,
  menu: null,
  lastTick: performance.now()
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function scheduleCursorBite(now = performance.now()) {
  return now + rand(18000, 36000);
}

function assetPath(relPath) {
  return `./assets/pets/${relPath}`;
}

function activityMinX() {
  const pet = state.pet;
  const work = state.workArea;
  if (pet?.mode === "elevated" || pet?.mode === "returning") {
    return work.x + work.width * 0.25;
  }
  return Math.max(work.x + 24, work.x + work.width - Math.min(820, work.width * 0.76));
}

function activityMaxX() {
  const work = state.workArea;
  return work.x + work.width - state.petSize - 28;
}

function groundY() {
  const work = state.workArea;
  return work.y + work.height - state.petSize - 18;
}

function minY() {
  return state.workArea.y + 20;
}

function showToast(text, duration = 2200) {
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toast.hidden = true;
  }, duration);
}

function hideContextMenu() {
  state.menu?.remove();
  state.menu = null;
}

function saveAddress(value, mode = "custom") {
  state.address = value.trim() || "\u8001\u7239";
  state.addressMode = mode;
  localStorage.setItem("jiujiu-address", state.address);
  localStorage.setItem("jiujiu-address-mode", state.addressMode);
  showToast(`\u79f0\u547c\uff1a${state.address}`);
}

async function showAddressInput() {
  document.querySelector(".address-editor")?.remove();
  await window.petAPI?.setInputMode?.(true);

  const form = document.createElement("form");
  form.className = "address-editor";
  form.innerHTML = `
    <label>\u4e5d\u4e5d\u600e\u4e48\u79f0\u547c\u4f60\uff1f</label>
    <input maxlength="12" />
    <small>Enter \u4fdd\u5b58\uff0cEsc \u53d6\u6d88</small>
  `;
  const input = form.querySelector("input");
  input.value = state.address;

  const close = async () => {
    form.remove();
    await window.petAPI?.setInputMode?.(false);
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    saveAddress(input.value, "custom");
    await close();
  });
  input.addEventListener("keydown", async (event) => {
    if (event.key === "Escape") await close();
  });
  input.addEventListener("blur", () => {
    setTimeout(() => {
      if (document.activeElement !== input) close();
    }, 80);
  });

  document.body.append(form);
  requestAnimationFrame(() => {
    input.focus();
    input.select();
  });
}

function setBubble(text, duration = 2400) {
  const pet = state.pet;
  if (!pet) return;
  pet.bubble.textContent = text;
  pet.bubble.hidden = false;
  clearTimeout(pet.bubbleTimer);
  pet.bubbleTimer = setTimeout(() => {
    pet.bubble.hidden = true;
  }, duration);
}

function togglePause() {
  const pet = state.pet;
  state.paused = !state.paused;
  hideContextMenu();
  if (state.paused) {
    pet.behavior = "";
    startIdleLoop();
    setBubble("\u6211\u5148\u5f85\u673a", 1500);
  } else {
    startWalk();
    setBubble("\u51fa\u53d1\uff01", 1200);
  }
}

function returnHome() {
  const pet = state.pet;
  hideContextMenu();
  state.paused = false;
  pet.behavior = "";
  pet.mode = "returning";
  pet.targetX = activityMaxX();
  pet.targetY = groundY();
  pet.speed = 72;
  setAction("walk");
  setBubble("\u56de\u53bb\u5566", 1300);
}

async function togglePassthrough() {
  state.passthroughOnly = !state.passthroughOnly;
  hideContextMenu();
  if (state.passthroughOnly && state.pet) {
    state.pet.behavior = "";
    state.pet.mode = "held";
    startIdleLoop();
  }
  await window.petAPI?.setPassthroughMode?.(state.passthroughOnly);
  showToast(state.passthroughOnly ? "\u7a7f\u900f\u6a21\u5f0f\uff1a\u5f00" : "\u7a7f\u900f\u6a21\u5f0f\uff1a\u5173");
}

async function toggleAlwaysOnTop() {
  state.alwaysOnTop = !state.alwaysOnTop;
  hideContextMenu();
  await window.petAPI?.setAlwaysOnTop?.(state.alwaysOnTop);
  showToast(state.alwaysOnTop ? "\u5df2\u7f6e\u9876" : "\u5df2\u964d\u4f4e\u5c42\u7ea7");
}

function triggerAction(action, text, repeat = 1) {
  hideContextMenu();
  state.paused = false;
  if (!hasAction(action)) return;
  state.pet.repeatAction = repeat > 1 ? { action, remaining: repeat - 1 } : null;
  startOneShot(action);
  if (text) setBubble(text, 1500);
}

function toggleRandomCursorBite() {
  state.randomCursorBite = !state.randomCursorBite;
  hideContextMenu();
  showToast(state.randomCursorBite ? "\u968f\u673a\u54ac\u9f20\u6807\uff1a\u5f00" : "\u968f\u673a\u54ac\u9f20\u6807\uff1a\u5173");
}

function toggleCursorLook() {
  state.cursorLookEnabled = !state.cursorLookEnabled;
  hideContextMenu();
  showToast(state.cursorLookEnabled ? "\u9760\u8fd1\u8f6c\u5934\uff1a\u5f00" : "\u9760\u8fd1\u8f6c\u5934\uff1a\u5173");
}

function setPetSize(size) {
  state.petSize = size;
  localStorage.setItem("jiujiu-pet-size", String(size));
  if (state.pet) {
    state.pet.y = groundY();
    layoutPet();
  }
  showToast(size === 190 ? "\u5927\u5c0f\uff1a\u5c0f" : size === 250 ? "\u5927\u5c0f\uff1a\u5927" : "\u5927\u5c0f\uff1a\u4e2d");
}

function toggleSedentaryReminder() {
  state.sedentaryReminder = !state.sedentaryReminder;
  localStorage.setItem("jiujiu-sedentary-reminder", state.sedentaryReminder ? "on" : "off");
  scheduleReminders(state.manifest);
  showToast(state.sedentaryReminder ? "\u4e45\u5750\u63d0\u9192\uff1a\u5f00" : "\u4e45\u5750\u63d0\u9192\uff1a\u5173");
}

function toggleWaterReminder() {
  state.waterReminder = !state.waterReminder;
  localStorage.setItem("jiujiu-water-reminder", state.waterReminder ? "on" : "off");
  scheduleReminders(state.manifest);
  showToast(state.waterReminder ? "\u559d\u6c34\u63d0\u9192\uff1a\u5f00" : "\u559d\u6c34\u63d0\u9192\uff1a\u5173");
}

function menuItem(label, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "menu-item";
  button.textContent = label;
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick();
  });
  return button;
}

function menuSeparator() {
  const separator = document.createElement("div");
  separator.className = "menu-separator";
  return separator;
}

function showContextMenu(event) {
  event.preventDefault();
  event.stopPropagation();
  window.petAPI?.showContextMenu?.({
    paused: state.paused,
    passthroughOnly: state.passthroughOnly,
    alwaysOnTop: state.alwaysOnTop,
    randomCursorBite: state.randomCursorBite,
    cursorLookEnabled: state.cursorLookEnabled,
    address: state.address,
    addressMode: state.addressMode,
    petSize: state.petSize,
    sedentaryReminder: state.sedentaryReminder,
    waterReminder: state.waterReminder
  });
}

function handleContextMenuCommand(command) {
  const commands = {
    togglePause,
    returnHome,
    togglePassthrough,
    toggleAlwaysOnTop,
    happyJump: () => triggerAction("happyJump", "\u563f\u563f", 3),
    toy: () => triggerAction("toy", "\u73a9\u7403\uff01", 3),
    sleep: () => triggerAction("sleep", "\u56f0\u4e86"),
    sizeSmall: () => setPetSize(190),
    sizeMedium: () => setPetSize(220),
    sizeLarge: () => setPetSize(250),
    toggleSedentaryReminder,
    toggleWaterReminder,
    toggleRandomCursorBite,
    toggleCursorLook,
    addressDad: () => saveAddress("\u8001\u7239", "dad"),
    addressMom: () => saveAddress("\u8001\u5988", "mom"),
    addressCustom: showAddressInput
  };
  commands[command]?.();
}

function layoutPet() {
  const pet = state.pet;
  pet.x = clamp(pet.x, state.workArea.x + 6, state.workArea.x + state.workArea.width - state.petSize - 6);
  pet.y = clamp(pet.y, minY(), state.workArea.y + state.workArea.height - state.petSize - 4);
  pet.el.style.setProperty("--x", `${PET_LOCAL_X}px`);
  pet.el.style.setProperty("--y", `${PET_LOCAL_Y}px`);
  pet.el.style.setProperty("--face", `${pet.face}`);
  pet.el.style.setProperty("--pet-size", `${state.petSize}px`);
  window.petAPI?.setWindowPosition({
    x: pet.x - PET_LOCAL_X,
    y: pet.y - PET_LOCAL_Y
  });
  window.petAPI?.setPetBounds?.({
    x: pet.x + state.petSize * 0.06,
    y: pet.y + state.petSize * 0.04,
    width: state.petSize * 0.88,
    height: state.petSize * 0.92
  });
}

function getFrames(action) {
  return state.manifest.pets[PET_ID].actions[action] ?? [];
}

function hasAction(action) {
  return getFrames(action).length > 0;
}

function setAction(action, options = {}) {
  const pet = state.pet;
  const frames = getFrames(action);
  if (!frames.length) return;

  const meta = actionMeta[action] ?? actionMeta.walk;
  pet.action = action;
  pet.meta = meta;
  pet.frames = frames;
  pet.frameIndex = options.startFrame ?? 0;
  pet.frameElapsed = 0;
  pet.frameMs = 1000 / meta.fps;
  pet.actionPauseUntil = 0;
  pet.actionPauseDone = false;
  pet.actionStartedAt = performance.now();
  pet.el.className = `pet ${action}`;
  pet.img.src = assetPath(frames[pet.frameIndex]);
}

function chooseTarget() {
  const pet = state.pet;
  const min = activityMinX();
  const max = activityMaxX();
  if (!pet) return rand(min, max);
  for (let i = 0; i < 8; i += 1) {
    const target = rand(min, max);
    if (Math.abs(target - pet.x) > 180) return target;
  }
  return pet.x < (min + max) / 2 ? max : min;
}

function startWalk(target = chooseTarget()) {
  const pet = state.pet;
  pet.targetX = clamp(target, activityMinX(), activityMaxX());
  if (Math.abs(pet.targetX - pet.x) < 24) {
    pet.targetX = pet.x < (activityMinX() + activityMaxX()) / 2 ? activityMaxX() : activityMinX();
  }
  pet.face = pet.targetX >= pet.x ? 1 : -1;
  pet.speed = rand(20, 34);
  pet.nextDecisionAt = performance.now() + rand(3200, 5600);
  pet.nextNonWalkAt = performance.now() + rand(7600, 12800);
  pet.transition = "walking";
  pet.behavior = "";
  pet.reachedTargetAt = 0;
  pet.walkStillSince = performance.now();
  pet.lastWalkX = pet.x;
  setAction("walk", { startFrame: Math.floor(rand(0, getFrames("walk").length)) });
}

function prepareWalk() {
  const pet = state.pet;
  pet.action = "settling";
  pet.transition = "preWalk";
  pet.nextDecisionAt = performance.now() + rand(260, 520);
  pet.afterSettle = "walk";
}

function startOneShot(action) {
  const pet = state.pet;
  pet.targetX = pet.x;
  pet.speed = 0;
  pet.nextDecisionAt = Infinity;
  pet.nextNonWalkAt = Infinity;
  pet.transition = "acting";
  pet.behavior = "";
  setAction(action);
}

function startIdleLoop() {
  const pet = state.pet;
  if (!hasAction("idle")) {
    prepareWalk();
    return;
  }
  pet.targetX = pet.x;
  pet.speed = 0;
  pet.nextDecisionAt = performance.now() + rand(3200, 7200);
  pet.nextNonWalkAt = Infinity;
  pet.transition = "idleLoop";
  pet.behavior = "";
  setAction("idle", { startFrame: Math.floor(rand(0, getFrames("idle").length)) });
}

function petCenter() {
  const pet = state.pet;
  return {
    x: pet.x + state.petSize / 2,
    y: pet.y + state.petSize / 2
  };
}

function cursorDistance() {
  if (!state.cursor || !state.pet) return Infinity;
  const center = petCenter();
  return Math.hypot(state.cursor.x - center.x, state.cursor.y - center.y);
}

function canReactToCursor(now) {
  const pet = state.pet;
  return (
    pet
    && state.cursor
    && !state.passthroughOnly
    && pet.mode === "ground"
    && !pet.dragging
    && !pet.pendingDrag
    && pet.behavior !== "cursorBite"
    && pet.transition !== "acting"
    && now > pet.cursorReactionLockUntil
  );
}

function maybeLookAtCursor(now) {
  const pet = state.pet;
  if (!state.cursorLookEnabled) return;
  if (!canReactToCursor(now) || !hasAction("lookCursor")) return;
  if (cursorDistance() > LOOK_CURSOR_RADIUS) return;
  if (!["walk", "idle", "settling"].includes(pet.action) && pet.transition !== "idleLoop") return;

  pet.face = state.cursor.x >= petCenter().x ? 1 : -1;
  pet.cursorReactionLockUntil = now + rand(6500, 9500);
  startOneShot("lookCursor");
}

function startCursorBite(now) {
  const pet = state.pet;
  if (!canReactToCursor(now) || !hasAction("biteCursor") || !hasAction("walk")) return false;
  const distance = cursorDistance();
  if (distance < CURSOR_BITE_MIN_DISTANCE || distance > CURSOR_BITE_MAX_DISTANCE) return false;

  pet.behavior = "cursorBite";
  pet.biteStartedAt = now;
  pet.speed = CURSOR_BITE_SPEED;
  pet.nextDecisionAt = Infinity;
  pet.nextNonWalkAt = Infinity;
  pet.transition = "walking";
  setAction("walk", { startFrame: Math.floor(rand(0, getFrames("walk").length)) });
  setBubble("\u902e\u5230\u4f60", 1200);
  return true;
}

function maybeStartRandomCursorBite(now) {
  const pet = state.pet;
  if (!state.randomCursorBite) return;
  if (!pet || now < pet.nextCursorBiteAt) return;
  pet.nextCursorBiteAt = scheduleCursorBite(now);
  if (Math.random() < 0.55) startCursorBite(now);
}

function updateCursorBite(now) {
  const pet = state.pet;
  if (pet.behavior !== "cursorBite") return false;
  if (state.passthroughOnly) {
    startWalk();
    return true;
  }
  if (!state.cursor || now - pet.biteStartedAt > 7600) {
    startWalk();
    return true;
  }

  pet.targetX = clamp(state.cursor.x - state.petSize / 2, activityMinX(), activityMaxX());
  pet.face = state.cursor.x >= petCenter().x ? 1 : -1;
  pet.speed = CURSOR_BITE_SPEED;

  if (Math.abs(state.cursor.x - petCenter().x) < 42) {
    pet.cursorReactionLockUntil = now + rand(9000, 13000);
    pet.nextCursorBiteAt = scheduleCursorBite(now);
    startOneShot("biteCursor");
    setBubble("\u54ac\u5230\u5566", 1400);
    return true;
  }
  return false;
}

function finishOneShot() {
  const pet = state.pet;
  const completedAction = pet.action;
  pet.frameIndex = pet.frames.length - 1;
  pet.img.src = assetPath(pet.frames[pet.frameIndex]);
  pet.nextDecisionAt = performance.now() + (transitionHold[pet.action] ?? 520);
  pet.nextNonWalkAt = performance.now() + rand(2800, 5200);
  pet.afterSettle = pet.action === "sleep" ? "stretchStand" : "";
  if (pet.repeatAction?.action === completedAction && pet.repeatAction.remaining > 0) {
    pet.repeatAction.remaining -= 1;
    pet.afterSettle = completedAction;
  } else {
    pet.repeatAction = null;
  }
  pet.action = "settling";
  pet.transition = "settling";
}

function weightedAction() {
  const choices = [
    ["idle", 5],
    ["walk", 4],
    ["lookCursor", 3],
    ["yawn", 2],
    ["stretchStand", 2],
    ["groomFace", 2],
    ["scratchEar", 2],
    ["toy", 2],
    ["pawScreen", 1],
    ["happyJump", 1],
    ["sleep", 1]
  ].filter(([action]) => hasAction(action));
  const total = choices.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = Math.random() * total;
  for (const [action, weight] of choices) {
    roll -= weight;
    if (roll <= 0) return action;
  }
  return choices[0]?.[0] ?? "walk";
}

function chooseIdleAction() {
  const pet = state.pet;
  if (pet.transition === "stopping") {
    pet.transition = "settling";
    pet.nextDecisionAt = performance.now() + 360;
    pet.action = "settling";
    return;
  }

  if (pet.afterSettle) {
    const next = pet.afterSettle;
    pet.afterSettle = "";
    if (next === "walk") {
      startWalk();
      return;
    }
    startOneShot(next);
    return;
  }

  if (pet.forceAction) {
    const forced = pet.forceAction;
    pet.forceAction = "";
    startOneShot(forced);
    return;
  }

  const action = weightedAction();
  if (action === "walk") prepareWalk();
  else if (action === "idle") startIdleLoop();
  else startOneShot(action);
}

function advanceFrame(dt) {
  const pet = state.pet;
  if (pet.action === "settling") return;
  if (pet.actionPauseUntil) {
    if (performance.now() < pet.actionPauseUntil) return;
    pet.actionPauseUntil = 0;
  }
  pet.frameElapsed += dt;
  if (pet.frameElapsed < pet.frameMs) return;
  pet.frameElapsed %= pet.frameMs;

  const next = pet.frameIndex + 1;
  if (next < pet.frames.length) {
    pet.frameIndex = next;
    if (pet.meta.pauseAt && !pet.actionPauseDone && pet.frameIndex >= Math.floor(pet.frames.length * pet.meta.pauseAt)) {
      pet.actionPauseDone = true;
      pet.actionPauseUntil = performance.now() + pet.meta.pauseMs;
    }
  } else if (pet.meta.loop) {
    pet.frameIndex = 0;
  } else if (pet.meta.holdLast) {
    pet.frameIndex = pet.frames.length - 1;
    if (performance.now() - pet.actionStartedAt > 5200) chooseIdleAction();
  } else {
    finishOneShot();
    return;
  }

  pet.img.src = assetPath(pet.frames[pet.frameIndex]);
}

function movePet(dt) {
  const pet = state.pet;
  if (!pet.meta.canMove || pet.dragging) return;

  const dx = pet.targetX - pet.x;
  if (pet.transition === "stopping") {
    pet.speed = Math.max(0, pet.speed - 34 * dt / 1000);
    if (pet.speed <= 2) {
      chooseIdleAction();
      return;
    }
  }

  if (Math.abs(dx) < 5) {
    pet.x = pet.targetX;
    if (pet.transition === "walking" && pet.behavior !== "cursorBite") {
      if (!pet.reachedTargetAt) pet.reachedTargetAt = performance.now();
      if (performance.now() - pet.reachedTargetAt > 260) {
        startWalk();
      }
    }
    if (performance.now() > pet.nextDecisionAt) {
      pet.transition = "stopping";
      pet.speed = Math.min(pet.speed, 24);
    }
    return;
  }

  pet.face = dx >= 0 ? 1 : -1;
  pet.x += Math.sign(dx) * Math.min(Math.abs(dx), pet.speed * dt / 1000);
  pet.reachedTargetAt = 0;
}

function startDragging(event) {
  const pet = state.pet;
  if (!pet.pendingDrag) return;
  pet.dragging = true;
  pet.dragStartedAt = performance.now();
  window.petAPI?.setDragging?.(true);
  pet.pendingDrag = false;
  const point = pet.lastPointer ?? event;
  pet.dragOffset.x = point.screenX - pet.x;
  pet.dragOffset.y = point.screenY - pet.y;
  pet.el.classList.add("dragging");
  if (hasAction("dragStruggle")) setAction("dragStruggle");
  setBubble("\u653e\u5f00\u6211\u5440", 1300);
}

function finishDragging(event = null) {
  const pet = state.pet;
  if (!pet) return;
  clearTimeout(pet.longPressTimer);
  if (event?.screenX !== undefined) {
    pet.lastPointer = { screenX: event.screenX, screenY: event.screenY };
  }
  pet.pendingDrag = false;

  if (pet.dragging) {
    pet.dragging = false;
    pet.dragStartedAt = 0;
    window.petAPI?.setDragging?.(false);
    pet.suppressClickUntil = performance.now() + 450;
    pet.cursorReactionLockUntil = performance.now() + 5000;
    pet.nextCursorBiteAt = scheduleCursorBite(performance.now() + 5000);
    pet.el.classList.remove("dragging");
    if (state.passthroughOnly) {
      pet.behavior = "";
      pet.mode = "held";
      startIdleLoop();
    } else if (pet.y < groundY() - 60) {
      enterElevatedMode();
    } else {
      pet.mode = "ground";
      pet.y = groundY();
      startWalk();
    }
    setBubble(randomItem(phrases), 1600);
  }

  if (event?.pointerId !== undefined && pet.el.hasPointerCapture?.(event.pointerId)) {
    pet.el.releasePointerCapture(event.pointerId);
  }
}

function enterElevatedMode() {
  const pet = state.pet;
  pet.mode = "elevated";
  pet.elevatedUntil = performance.now() + ELEVATED_RETURN_MS;
  pet.targetY = pet.y;
  setBubble("\u6211\u5728\u4e0a\u9762\u5de1\u903b", 1800);
  startWalk(chooseTarget());
}

function returnToBottomRight() {
  const pet = state.pet;
  pet.mode = "returning";
  pet.targetX = activityMaxX();
  pet.targetY = groundY();
  pet.speed = 58;
  setAction("walk");
}

function updateVerticalMode(dt, now) {
  const pet = state.pet;
  if (pet.dragging) return;

  if (pet.mode === "ground") {
    pet.y = groundY();
    return;
  }

  if (pet.mode === "elevated") {
    pet.y = pet.targetY;
    if (now > pet.elevatedUntil) returnToBottomRight();
    return;
  }

  if (pet.mode === "returning") {
    const dx = pet.targetX - pet.x;
    const dy = pet.targetY - pet.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 6) {
      pet.x = pet.targetX;
      pet.y = pet.targetY;
      pet.mode = "ground";
      startWalk();
      return;
    }
    const step = Math.min(distance, 72 * dt / 1000);
    pet.face = dx >= 0 ? 1 : -1;
    pet.x += dx / distance * step;
    pet.y += dy / distance * step;
  }
}

function tick(now) {
  const dt = clamp(now - state.lastTick, 8, 50);
  state.lastTick = now;

  const pet = state.pet;
  advanceFrame(dt);

  if (state.paused && !pet.dragging) {
    if (pet.action !== "idle" && hasAction("idle")) startIdleLoop();
  } else if (
    state.passthroughOnly
    && !pet.dragging
    && pet.mode !== "returning"
    && !["acting", "settling"].includes(pet.transition)
  ) {
    pet.behavior = "";
    if (pet.action !== "idle" && hasAction("idle")) startIdleLoop();
  } else if (pet.dragging) {
    if (pet.dragStartedAt && now - pet.dragStartedAt > 15000) {
      finishDragging();
      layoutPet();
      requestAnimationFrame(tick);
      return;
    }
    pet.x = pet.lastPointer.screenX - pet.dragOffset.x;
    pet.y = pet.lastPointer.screenY - pet.dragOffset.y;
  } else {
    updateVerticalMode(dt, now);
    updateCursorBite(now);
    if (now > pet.nextNonWalkAt && pet.action === "walk" && pet.mode !== "returning") {
      pet.transition = "stopping";
      pet.speed = Math.min(pet.speed, 24);
    }
    if (pet.mode !== "returning") movePet(dt);
    if (pet.action === "walk" && pet.behavior !== "cursorBite") {
      if (Math.abs(pet.x - pet.lastWalkX) > 0.6) {
        pet.lastWalkX = pet.x;
        pet.walkStillSince = now;
      } else if (pet.transition === "walking" && now - pet.walkStillSince > 1800) {
        startWalk();
      }
    }
    maybeLookAtCursor(now);
    maybeStartRandomCursorBite(now);
    if (now > pet.nextDecisionAt && (pet.action === "walk" || pet.action === "settling" || pet.transition === "idleLoop")) chooseIdleAction();
  }

  layoutPet();
  requestAnimationFrame(tick);
}

function createPet(manifest) {
  const data = manifest.pets[PET_ID];
  const el = document.createElement("section");
  el.className = "pet";
  el.dataset.pet = PET_ID;
  el.title = `${data.name}: long press and drag`;

  const img = document.createElement("img");
  img.alt = data.name;

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.hidden = true;

  el.append(img, bubble);
  stage.append(el);

  const pet = {
    data,
    el,
    img,
    bubble,
    x: activityMaxX(),
    y: groundY(),
    face: -1,
    action: "",
    meta: actionMeta.walk,
    frames: [],
    frameIndex: 0,
    frameElapsed: 0,
    frameMs: 100,
    targetX: activityMinX(),
    speed: 38,
    nextDecisionAt: performance.now() + 3000,
    nextNonWalkAt: performance.now() + 5000,
    transition: "idle",
    behavior: "",
    repeatAction: null,
    afterSettle: "",
    forceAction: "stretchStand",
    mode: "ground",
    targetY: groundY(),
    elevatedUntil: 0,
    pendingDrag: false,
    pointerDownAt: 0,
    pointerDownPoint: { screenX: 0, screenY: 0 },
    lastPointer: { screenX: 0, screenY: 0 },
    longPressTimer: 0,
    suppressClickUntil: 0,
    dragging: false,
    dragStartedAt: 0,
    dragOffset: { x: 0, y: 0 },
    reachedTargetAt: 0,
    walkStillSince: performance.now(),
    lastWalkX: activityMaxX(),
    nextCursorBiteAt: scheduleCursorBite(),
    cursorReactionLockUntil: 0,
    biteStartedAt: 0
  };

  state.pet = pet;

  el.addEventListener("pointerdown", (event) => {
    hideContextMenu();
    pet.pendingDrag = true;
    pet.pointerDownAt = performance.now();
    pet.pointerDownPoint = { screenX: event.screenX, screenY: event.screenY };
    pet.lastPointer = { screenX: event.screenX, screenY: event.screenY };
    el.setPointerCapture(event.pointerId);
    clearTimeout(pet.longPressTimer);
    pet.longPressTimer = setTimeout(() => startDragging(event), LONG_PRESS_MS);
  });

  el.addEventListener("pointermove", (event) => {
    pet.lastPointer = { screenX: event.screenX, screenY: event.screenY };
    if (!pet.pendingDrag || pet.dragging) return;
    const moved = Math.hypot(event.screenX - pet.pointerDownPoint.screenX, event.screenY - pet.pointerDownPoint.screenY);
    if (moved >= DRAG_MOVE_THRESHOLD || performance.now() - pet.pointerDownAt >= LONG_PRESS_MS) startDragging(event);
  });

  el.addEventListener("pointerup", (event) => {
    finishDragging(event);
  });

  el.addEventListener("pointercancel", () => {
    finishDragging();
  });

  window.addEventListener("pointerup", finishDragging);
  window.addEventListener("mouseup", finishDragging);
  window.addEventListener("blur", () => finishDragging());

  el.addEventListener("click", () => {
    if (performance.now() < pet.suppressClickUntil) return;
    startOneShot(hasAction("biteCursor") && Math.random() < 0.65 ? "biteCursor" : "pawScreen");
    setBubble("\u62cd\u4f60\uff01", 1500);
  });

  el.addEventListener("dblclick", () => {
    if (performance.now() < pet.suppressClickUntil) return;
    startOneShot("toy");
    setBubble("\u73a9\u7403\uff01", 1500);
  });

  el.addEventListener("contextmenu", showContextMenu);

  startWalk();
  layoutPet();
}

function scheduleReminders(manifest) {
  clearInterval(state.sedentaryTimer);
  clearInterval(state.waterTimer);
  state.sedentaryTimer = 0;
  state.waterTimer = 0;
  if (state.sedentaryReminder) {
    state.sedentaryTimer = setInterval(() => setBubble(`${state.address}\u8d77\u6765\u6d3b\u52a8\u5566\uff01`, 4200), manifest.reminders.sedentaryMinutes * 60 * 1000);
  }
  if (state.waterReminder) {
    state.waterTimer = setInterval(() => setBubble(`${state.address}\u8be5\u559d\u6c34\u5566\uff01`, 4200), manifest.reminders.waterMinutes * 60 * 1000);
  }
}

function greetingByTime() {
  const hour = new Date().getHours();
  if (hour < 11) return `\u65e9\u5b89${state.address}`;
  if (hour < 18) return `\u5348\u5b89${state.address}`;
  return "\u665a\u4e0a\u597d\u5440";
}

async function boot() {
  state.workArea = await (window.petAPI?.getDisplayWorkArea?.() ?? Promise.resolve({
    x: 0,
    y: 0,
    width: screen.availWidth || innerWidth,
    height: screen.availHeight || innerHeight
  }));
  const res = await fetch("./assets/pets/manifest.json");
  state.manifest = await res.json();

  createPet(state.manifest);
  await window.petAPI?.setPassthroughMode?.(state.passthroughOnly);

  let cursorPollInFlight = false;
  setInterval(async () => {
    if (cursorPollInFlight) return;
    cursorPollInFlight = true;
    try {
      state.cursor = await window.petAPI?.getCursorPosition?.();
    } finally {
      cursorPollInFlight = false;
    }
  }, CURSOR_POLL_MS);

  window.petAPI?.onPassthroughMode((enabled) => {
    state.passthroughOnly = enabled;
    showToast(enabled ? "\u7a7f\u900f\u6a21\u5f0f\uff1a\u5f00" : "\u7a7f\u900f\u6a21\u5f0f\uff1a\u5173");
  });
  window.petAPI?.onContextMenuCommand(handleContextMenuCommand);

  setTimeout(() => setBubble(greetingByTime(), 2600), 900);
  scheduleReminders(state.manifest);
  requestAnimationFrame((now) => {
    state.lastTick = now;
    requestAnimationFrame(tick);
  });
}

boot().catch((error) => {
  showToast(`\u542f\u52a8\u5931\u8d25\uff1a${error.message}`, 8000);
});
