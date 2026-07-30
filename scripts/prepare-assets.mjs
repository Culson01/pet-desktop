import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import heicConvert from "heic-convert";

const sourceRoot = "C:/Users/Culson/Desktop/pet";
const targetRoot = path.resolve("assets/pets");
const tempRoot = path.resolve("assets/.tmp");
const bundledPython = "C:/Users/Culson/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe";
const pythonExe = process.env.PET_DESKTOP_PYTHON || bundledPython;

const pets = {
  jiujiu: {
    id: "jiujiu",
    name: "\u4e5d\u4e5d",
    species: "cat",
    breed: "\u5e03\u5076\u732b",
    gender: "\u6bcd",
    personality: ["\u8c03\u76ae", "\u6d3b\u6cfc", "\u8d2a\u5403"],
    folder: "cat1-\u4e5d\u4e5d",
    actions: {}
  },
  qiqi: {
    id: "qiqi",
    name: "\u4e03\u4e03",
    species: "cat",
    breed: "\u82f1\u77ed\u94f6\u6e10\u5c42",
    gender: "\u516c",
    personality: ["\u7a33\u91cd", "\u8d2a\u5403"],
    folder: "cat2-\u4e03\u4e03",
    actions: {}
  },
  lulu: {
    id: "lulu",
    name: "\u565c\u565c",
    species: "dog",
    breed: "\u5409\u5a03\u5a03",
    gender: "\u516c",
    personality: ["\u5c0f\u5de7", "\u8c03\u76ae", "\u7231\u62a2\u4f4d\u7f6e"],
    folder: "dog1-\u565c\u565c",
    actions: {}
  }
};

const fileMap = new Map([
  ["\u4e5d\u4e5d\u4fa7\u97621.png", ["jiujiu", "walk", "jiujiu-side-1.png"]],
  ["\u4e5d\u4e5d\u6b63\u9762.png", ["jiujiu", "idle", "jiujiu-front-1.png"]],
  ["\u4e5d\u4e5d\u6b63\u97622.png", ["jiujiu", "excited", "jiujiu-front-2.png"]],
  ["\u4e5d\u4e5d\u8eba\u7740\u4f38\u61d2\u8170.png", ["jiujiu", "stretchLie", "jiujiu-stretch-lie.png"]],
  ["\u4e03\u4e03\u4fa7\u9762.png", ["qiqi", "walk", "qiqi-side-1.png"]],
  ["\u4e03\u4e03\u4fa7\u97622.png", ["qiqi", "walk", "qiqi-side-2.png"]],
  ["\u4e03\u4e03\u4fa7\u9762\u73a9\u7403.png", ["qiqi", "toy", "qiqi-ball-side.png"]],
  ["\u4e03\u4e03\u5750\u7740.HEIC", ["qiqi", "sit", "qiqi-sit.png"]],
  ["\u4e03\u4e03\u5f20\u5634\u53eb.png", ["qiqi", "excited", "qiqi-meow.png"]],
  ["\u4e03\u4e03\u63e3\u624b\u624b\u6bcd\u9e21\u8e72.png", ["qiqi", "lie", "qiqi-loaf.png"]],
  ["\u4e03\u4e03\u6b63\u9762.png", ["qiqi", "idle", "qiqi-front-1.png"]],
  ["\u4e03\u4e03\u6b63\u97622.png", ["qiqi", "idle", "qiqi-front-2.png"]],
  ["\u4e03\u4e03\u6b63\u9762\u73a9\u7403.png", ["qiqi", "toy", "qiqi-ball-front.png"]],
  ["\u4e03\u4e03\u6b63\u9762\u8eba.png", ["qiqi", "sleep", "qiqi-lie-front-1.png"]],
  ["\u4e03\u4e03\u6b63\u9762\u8eba1.png", ["qiqi", "sleep", "qiqi-lie-front-2.png"]],
  ["\u4e03\u4e03\u8214\u5c41\u80a1.png", ["qiqi", "groom", "qiqi-groom.png"]],
  ["\u565c\u565c-\u6b63\u97621.png", ["lulu", "idle", "lulu-front-1.png"]],
  ["\u565c\u565c\u4fa7\u9762.png", ["lulu", "walk", "lulu-side-1.png"]],
  ["\u565c\u565c\u4fa7\u97622.png", ["lulu", "walk", "lulu-side-2.png"]],
  ["\u565c\u565c\u6253\u54c8\u6b20.png", ["lulu", "sleepy", "lulu-yawn.png"]],
  ["\u565c\u565c\u6b63\u97622.png", ["lulu", "excited", "lulu-front-2.png"]],
  ["\u565c\u565c\u6b63\u9762\u548c\u4ed6\u7684\u73a9\u5177.png", ["lulu", "toy", "lulu-teddy.png"]]
]);

const interactionMap = new Map([
  ["\u4e5d\u4e5d\u4e03\u4e03\u4e92\u52a81.HEIC", ["jiujiu-qiqi", "play", "jiujiu-qiqi-play-1.png"]],
  ["\u4e5d\u4e5d\u4e03\u4e03\u4e92\u52a82.HEIC", ["jiujiu-qiqi", "play", "jiujiu-qiqi-play-2.png"]],
  ["\u4e5d\u4e5d\u4e03\u4e03\u4e92\u52a83.HEIC", ["jiujiu-qiqi", "play", "jiujiu-qiqi-play-3.png"]],
  ["\u565c\u565c\u548c\u4e5d\u4e5d\u8eba\u7740.png", ["jiujiu-lulu", "rest", "jiujiu-lulu-rest.png"]],
  ["\u565c\u565c\u548c\u4e5d\u4e5d\u4e92\u52a81.HEIC", ["jiujiu-lulu", "play", "jiujiu-lulu-play-1.png"]],
  ["\u565c\u565c\u548c\u4e5d\u4e5d\u4e92\u52a82.HEIC", ["jiujiu-lulu", "play", "jiujiu-lulu-play-2.png"]],
  ["\u565c\u565c\u548c\u4e5d\u4e5d\u4e92\u52a83.HEIC", ["jiujiu-lulu", "play", "jiujiu-lulu-play-3.png"]],
  ["\u565c\u565c\u548c\u4e5d\u4e5d\u4e92\u52a84.HEIC", ["jiujiu-lulu", "play", "jiujiu-lulu-play-4.png"]],
  ["\u565c\u565c\u548c\u4e5d\u4e5d\u4e92\u52a85.HEIC", ["jiujiu-lulu", "play", "jiujiu-lulu-play-5.png"]]
]);

async function resetTarget() {
  await fs.rm(targetRoot, { recursive: true, force: true });
  await fs.rm(tempRoot, { recursive: true, force: true });
  await fs.mkdir(targetRoot, { recursive: true });
  await fs.mkdir(tempRoot, { recursive: true });
  for (const petId of Object.keys(pets)) {
    await fs.mkdir(path.join(targetRoot, petId), { recursive: true });
  }
  await fs.mkdir(path.join(targetRoot, "interactions"), { recursive: true });
}

async function decodeSource(source) {
  if (source.toLowerCase().endsWith(".heic")) {
    const inputBuffer = await fs.readFile(source);
    const outputBuffer = await heicConvert({
      buffer: inputBuffer,
      format: "PNG",
      quality: 1
    });
    return Buffer.from(outputBuffer);
  }
  return fs.readFile(source);
}

async function makeTransparent(source, target, maxSize) {
  const decoded = await decodeSource(source);
  const tempName = `${path.basename(target, ".png")}-source.png`;
  const tempPath = path.join(tempRoot, tempName);
  await fs.writeFile(tempPath, decoded);

  const result = spawnSync(
    pythonExe,
    [path.resolve("scripts/remove-bg.py"), tempPath, target, String(maxSize)],
    { encoding: "utf8", stdio: "pipe" }
  );

  if (result.status !== 0) {
    throw new Error(`Background removal failed for ${source}\n${result.stdout}\n${result.stderr}`);
  }
}

function pushAction(petId, action, relPath) {
  pets[petId].actions[action] ??= [];
  pets[petId].actions[action].push(relPath.replaceAll("\\", "/"));
}

async function collectFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await collectFiles(fullPath));
    if (entry.isFile()) files.push(fullPath);
  }
  return files;
}

await resetTarget();

for (const pet of Object.values(pets)) {
  const folder = path.join(sourceRoot, pet.folder);
  const files = await fs.readdir(folder);
  for (const fileName of files) {
    const mapping = fileMap.get(fileName);
    if (!mapping) continue;
    const [petId, action, cleanName] = mapping;
    const relPath = path.join(petId, cleanName);
    console.log(`Cutting out ${fileName} -> ${relPath}`);
    await makeTransparent(path.join(folder, fileName), path.join(targetRoot, relPath), 820);
    pushAction(petId, action, relPath);
  }
  delete pet.folder;
}

const interactions = {};
const interactionFiles = await collectFiles(path.join(sourceRoot, "\u4e92\u52a8\u56fe\u7247"));
for (const source of interactionFiles) {
  const fileName = path.basename(source);
  const mapping = interactionMap.get(fileName);
  if (!mapping) continue;
  const [pairId, action, cleanName] = mapping;
  interactions[pairId] ??= { id: pairId, actions: {} };
  interactions[pairId].actions[action] ??= [];
  const relPath = path.join("interactions", cleanName);
  console.log(`Cutting out ${fileName} -> ${relPath}`);
  await makeTransparent(source, path.join(targetRoot, relPath), 1100);
  interactions[pairId].actions[action].push(relPath.replaceAll("\\", "/"));
}

const manifest = {
  generatedAt: new Date().toISOString(),
  sourceRoot,
  transparentCutouts: true,
  weather: {
    city: "\u8d35\u5dde\u8354\u6ce2",
    latitude: 25.41,
    longitude: 107.89
  },
  interactionMode: {
    defaultClickable: true,
    passthroughShortcut: "Ctrl+Alt+P",
    reloadShortcut: "Ctrl+Alt+R"
  },
  reminders: {
    sedentaryMinutes: 60,
    waterMinutes: 120,
    sedentaryText: "\u8001\u7239\u8d77\u6765\u6d3b\u52a8\u5566\uff01",
    waterText: "\u8001\u7239\u8be5\u559d\u6c34\u5566\uff01"
  },
  pets,
  interactions,
  relationships: {
    "jiujiu-qiqi": { affinity: 0.9, playfulness: 0.86 },
    "jiujiu-lulu": { affinity: 0.82, playfulness: 0.92 },
    "qiqi-lulu": { affinity: 0.18, playfulness: 0.15 }
  }
};

await fs.writeFile(
  path.join(targetRoot, "manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
  "utf8"
);

await fs.rm(tempRoot, { recursive: true, force: true });
console.log(`Prepared transparent assets in ${targetRoot}`);
