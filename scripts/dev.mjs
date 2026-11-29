import { spawn } from "node:child_process";

const npmArgs = ["--prefix"];
const npmCli = process.env.npm_execpath;
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const children = [];
let stopping = false;

function startProject(prefix) {
  const args = [...npmArgs, prefix, "run", "dev"];
  const child = npmCli
    ? spawn(process.execPath, [npmCli, ...args], { stdio: "inherit" })
    : spawn(npmCommand, args, {
        stdio: "inherit",
        shell: process.platform === "win32",
      });
  children.push(child);
  child.on("error", (error) => {
    console.error(`Could not start ${prefix}:`, error.message);
    stop(1);
  });
  child.on("exit", (code, signal) => {
    if (stopping) return;
    console.error(`${prefix} stopped${signal ? ` (${signal})` : ` with exit code ${code}`}.`);
    stop(code ?? 1);
  });
}

function stop(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
  const forceStop = setTimeout(() => {
    for (const child of children) {
      if (child.exitCode === null) child.kill("SIGKILL");
    }
  }, 3000);
  forceStop.unref();
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

console.log("Starting API and frontend. Press Ctrl+C to stop both.");
startProject("backend");
startProject("frontend");
