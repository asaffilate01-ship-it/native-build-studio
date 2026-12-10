# Local Studio multi-provider planning

This optional local Python Studio integration is disabled by default. Set
`FACTORY_AI_ENABLED=true` explicitly and choose `FACTORY_AI_PROVIDER` from
`openai`, `anthropic`, `gemini`. Set the matching server-only API key and model:
`OPENAI_API_KEY` / `OPENAI_MODEL`, `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL`,
or `GEMINI_API_KEY` / `GEMINI_MODEL`. Choose a provider model available to your
account; no model is guessed or provisioned. Set `FACTORY_AI_MAX_OUTPUT_TOKENS`
between 256 and 8192 (default 2500). Set provider-side spending limits separately.

The local Studio requires a checkbox and confirmation before sending a brief.
Only the supplied planning text goes to the selected provider; source repository
and ref are omitted. Do not put secrets, personal data, proprietary logs or
unapproved material in goals. There is no automatic fallback, retry, tool
execution, code mutation, signing, publication or live MCP connection. No keys
or raw provider errors are shown in the UI. OpenAI requests specify store=false;
this is not a general promise about provider retention. Review provider terms.
No live API calls are made by unit tests. Hosted AI workspace execution and
tenant-specific quotas remain separate work.

API references:
- https://developers.openai.com/api/reference/resources/responses/methods/create
- https://platform.claude.com/docs/en/api/messages
- https://aistudio.google.com/api-reference/generate-content
