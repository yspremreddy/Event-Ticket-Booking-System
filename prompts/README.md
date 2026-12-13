# Raw AI chat history

These are the complete Claude Code session logs for this project, copied from
`~/.claude/projects/<project>/` by [`scripts/export-prompts.py`](../scripts/export-prompts.py).

- `<session-id>.jsonl` is the main session. Each line is one JSON event: a user message, an assistant message, a tool call or a tool result, in order.
- `<session-id>/subagents/*.jsonl` holds the background research agent that wrote `docs/research/stack-research.md`.

**Not summarised or edited.** As the brief allows, the only changes are redactions of personal information and local paths:

| Original | Replaced with |
| --- | --- |
| home folder path | `~` |
| OS username | `[user]` |
| machine hostname | `[host]` |
| personal email | `[email]` |
| personal name | `[name]` |

The script is a plain text substitution. It checks that every line still parses as JSON and that no embedded image data was altered.

To read the conversation without the tool noise:

```bash
jq -r 'select(.type=="user" or .type=="assistant") | .message.content | if type=="string" then . else map(.text? // empty) | join("\n") end' prompts/*.jsonl | less
```
