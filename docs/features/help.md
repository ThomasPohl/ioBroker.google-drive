# Help for AI agents and script authors

➡️ See the [sendTo API documentation](../sendTo-API.md) for general usage and all available commands.

`help` answers a description of all commands. It works without configuration and without a message object, so an AI
agent (e.g. ioBroker.pi-agent, or the MCP server with `send_to`) can ask the instance what it can do.

Parameters: none (`{}`).

**Callback result:** `{ help, commands }`
- `help`: English text with every command, its parameters, results, limits and how to talk to the user.
- `commands`: `[{ command, write }, ...]`; `write` is `true` when the command changes Google Drive.

`io-package.json` declares `supportedMessages.help`.

## Javascript

```javascript
sendTo('google-drive.0', 'help', {}, result => log(result.help));
```
