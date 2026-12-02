# Migrating Pi profiles to 1.7.0

Pi 1.7.0 uses `azure` as the provider ID. The API protocol name stays `azure-openai-responses`. Existing `AZURE_OPENAI_*` environment variables still apply. A user who only needs a fresh profile can point `PI_CODING_AGENT_DIR` at a new directory and use `pi --model azure/<deployment>`.

Stop all Pi processes that use the old profile. Keep the source and destination parent private and quiescent throughout the copy. Use a destination on a filesystem that supports the original permissions. The helper expects the agent directory containing `settings.json`, typically `~/.pi/agent`.

```sh
holyclaude-migrate-pi-profile ~/.pi/agent ~/.pi/agent-1.7
holyclaude-migrate-pi-profile ~/.pi/agent ~/.pi/agent-1.7 --apply
export PI_CODING_AGENT_DIR="$HOME/.pi/agent-1.7"
pi auth check --provider azure --json --no-refresh
pi --list-models
```

The first command validates the source in memory. The second copies the profile to a new destination, including credential files, and preserves file modes. It renames Azure provider keys in auth.json and models.json, the default provider, provider prefixes in enabledModels, modelThinkingLevels and compaction.modelOverrides, and provider metadata on version-3 session model changes, assistant messages and usage records under sessions/. The assistant message also identifies the model to restore on resume. Historical text, tool calls, model IDs, deployment URLs, API protocol identifiers, token budgets and thinking levels keep their original values. Resume the copied JSONL file with `pi --session /absolute/path/to/copied/session.jsonl`. Upstream warns that the previous prompt cache may no longer be reusable.

Profiles containing installed extensions, configured packages, mixed old/current Azure identities, symlinks or special files require manual review. Work on a private copy. Identify which provider each registration owns before choosing a new name. Keep distinct registrations and credentials distinct. Review workspace .pi files, external sessions, extension paths, custom provider IDs, wildcard provider selectors and package-specific state separately. The helper only handles the exact legacy provider and its literal slash-prefixed selectors. A custom extension may implement either ID with different semantics.

Pi removed the shouldStopAfterTurn hook and changed session and extension events. Check each extension against the 1.7 SDK, including custom tool capability checks using `"name" in tools`. Exercise the reviewed extension with a disposable profile. To return to the old behavior, use the older Pi executable with the original profile.
