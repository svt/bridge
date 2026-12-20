# Agent plugin
An MCP client, server and host for using agents within Bridge.

Configure a provider and model in Agent settings to use the Agent widget or ask the agent from the palette. Search or select an existing session in the palette to return to its conversation; sessions are also available in the widget's session list.

The provider API key is stored using the plugin secrets API instead of shared state. Existing keys in user defaults are not migrated or removed and may remain visible in shared state. Enter the key again in Agent settings to store it securely. Electron provides secure storage; the Node backend is not implemented, so API keys cannot yet be stored or used in headless deployments.

Sessions, messages and model context are kept in memory per workspace and are lost when the plugin or workspace stops. Existing sessions keep their original model settings when settings change; new sessions use the updated settings. Pending tool approvals remain available when switching or closing views, and deleting a session denies its pending approval.

The palette uses unexposed agent session commands and session-scoped events. It does not expose those commands in the regular command list.
