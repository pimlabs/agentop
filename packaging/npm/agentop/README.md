# @pimlabs/agentop

npm distribution of [agentop](https://github.com/pimlabs/agentop): a read-only
monitor for Claude Code multi-agent workflows, in a terminal, a browser, or
VS Code.

```
npm install -g @pimlabs/agentop
agentop --version
```

## What it does

Claude Code writes a journal and one transcript per subagent to disk while a
workflow runs. agentop reads those files and shows you the run: how many agents
started, how many reported back, which ones failed or went quiet, and what they
cost in tokens.

It never connects to Claude Code through an API, needs no key and no account,
and contacts nobody. `agentop serve` is the one part that touches a network,
and it only **listens**, on loopback unless you say otherwise.

```
agentop                 # the newest run, across ~/.claude and ~/.claude-work
agentop e63f            # a run whose id contains this, a prefix is enough
agentop --demo          # a built-in sample run, no file is ever read
agentop serve           # the same information over HTTP, plus a browser dashboard
agentop runs --json     # one JSON document for a script, then exit
agentop -h              # the full usage text
```

The [main README](https://github.com/pimlabs/agentop#readme) documents the key
map, the JSON contract, the browser dashboard and the VS Code extension.

## How this package works

It is a thin shim (`bin/agentop.js`) that execs a prebuilt Go binary shipped as
a platform-specific `optionalDependency` (`@pimlabs/agentop-<os>-<arch>`). npm
downloads only the one matching your machine, so an install is one small
package plus one binary, not six.

Supported platforms: `darwin-x64`, `darwin-arm64`, `linux-x64`, `linux-arm64`,
`win32-x64`, `win32-arm64`. Node 16 or newer.

Nothing is compiled at install time, so there is no fallback build. Two
failures name themselves clearly if you hit them:

- `unsupported platform <os>/<arch>` means your machine is not in the list
  above.
- `optional dependency "@pimlabs/agentop-<os>-<arch>" is not installed` means
  npm skipped it, usually because of `--no-optional` or an offline install.
  Reinstall with `npm install --include=optional`.

**On macOS the binary is not signed or notarized.** If Gatekeeper blocks it,
clear the quarantine attribute on the binary inside the platform package:

```
xattr -d com.apple.quarantine "$(npm root -g)/@pimlabs/agentop-darwin-arm64/bin/agentop"
```

Homebrew and the install script clear it for you. See the alternatives below if
you would rather not deal with this.

## Other install routes

```
brew install pimlabs/tap/agentop     # macOS only, it is a cask
curl -fsSL https://agentop.pimlabs.id/install | sh                                 # macOS and Linux
```

This npm package is the only route that covers Windows without downloading an
archive by hand. All four are compared in the
[main README](https://github.com/pimlabs/agentop#install).

## License

MIT.
