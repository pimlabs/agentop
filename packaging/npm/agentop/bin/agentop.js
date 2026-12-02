#!/usr/bin/env node
"use strict";

// Thin shim: agentop itself is a Go binary. This package only carries an
// optionalDependency per os/arch (npm/platform/<os-arch>); npm installs the
// one matching the current machine and skips the rest. This file just finds
// that package and execs its binary, forwarding argv/stdio untouched.

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

// Map Node's os.platform()/os.arch() to the npm package name suffix. Keep in
// sync with the goos/goarch matrix in .goreleaser.yaml and the directories
// under npm/platform/.
const PLATFORMS = {
  "darwin-x64": "@pimlabs/agentop-darwin-x64",
  "darwin-arm64": "@pimlabs/agentop-darwin-arm64",
  "linux-x64": "@pimlabs/agentop-linux-x64",
  "linux-arm64": "@pimlabs/agentop-linux-arm64",
  "win32-x64": "@pimlabs/agentop-win32-x64",
  "win32-arm64": "@pimlabs/agentop-win32-arm64",
};

function main() {
  const key = `${process.platform}-${process.arch}`;
  const pkgName = PLATFORMS[key];

  if (!pkgName) {
    console.error(
      `agentop: unsupported platform ${process.platform}/${process.arch}. ` +
        `agentop ships prebuilt binaries for: ${Object.keys(PLATFORMS).join(", ")}. ` +
        `Install from source or via Homebrew/install.sh instead: https://github.com/pimlabs/agentop`
    );
    process.exit(1);
  }

  const binName = process.platform === "win32" ? "agentop.exe" : "agentop";
  let binPath;
  try {
    // require.resolve finds the platform package's package.json; the binary
    // sits next to it under bin/.
    const pkgJsonPath = require.resolve(`${pkgName}/package.json`);
    binPath = path.join(path.dirname(pkgJsonPath), "bin", binName);
  } catch (err) {
    console.error(
      `agentop: optional dependency "${pkgName}" is not installed for your platform ` +
        `(detected ${process.platform}/${process.arch}). ` +
        "This usually means npm skipped it, e.g. because of --no-optional, " +
        "an offline/cached install, or a platform mismatch. Try reinstalling " +
        "with `npm install --include=optional`, or fall back to Homebrew/install.sh: " +
        "https://github.com/pimlabs/agentop"
    );
    process.exit(1);
  }

  // npm forces 0755 only on files listed under "bin", and the platform
  // packages ship the binary as ordinary content. The execute bit survives the
  // current tar -> npm pack -> install chain, but nothing guarantees it will
  // after a change of runner or packer, and losing it fails with a bare
  // "permission denied" that tells the user nothing. Restoring it costs one
  // syscall; the failure it prevents costs a bug report.
  try {
    fs.chmodSync(binPath, 0o755);
  } catch {
    // Read-only install, or a platform without POSIX modes. Let the spawn
    // below produce the real error rather than guessing here.
  }

  const result = spawnSync(binPath, process.argv.slice(2), { stdio: "inherit" });

  if (result.error) {
    console.error(`agentop: failed to run "${binPath}": ${result.error.message}`);
    process.exit(1);
  }

  process.exit(result.status === null ? 1 : result.status);
}

main();
