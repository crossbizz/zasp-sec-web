---
title: "Review an MCP server before you connect it"
description: "Check the server owner, the tools it exposes, and the permissions behind those tools."
date: "2026-12-04"
topic: "MCP"
draft: false
---

An engineer adds a Model Context Protocol (MCP) server so an agent can find a ticket. Open the tool list before you approve it. Can it edit that ticket or close it too? Good question for the person who owns the server.

## Open the tool list

Write down where the server runs and which agents will connect to it. Ask how it signs in to the systems behind it. A read-only ticket lookup should run under an identity whose permissions fit that use, even if the same provider has an admin role that was quicker to set up.

Look at the actions individually. It's easy to skim past a write permission when the tool your team asked for is a search.

## Set a date to look again

Approvals get stale. When the server adds tools, changes its auth setup or starts handling a different team's data, bring the owner back in and check what changed. Record the reviewed tool set and the agent that uses it so the next person can tell what you've reviewed.

Does the MCP server show up in a coding agent rollout? [See what to bring to a coding-agent skills review.](/solutions/use-cases/coding-agent-skills/)

[Read the Zasp MCP governance docs.](https://zasp.docs.buildwithfern.com/concepts/mcp-governance)
