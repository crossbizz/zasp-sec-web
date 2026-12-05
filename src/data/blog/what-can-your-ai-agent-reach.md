---
title: "What can your AI agent reach?"
description: "Pick one agent and trace which identity it uses, what it can read, and who approves a change."
date: "2026-12-04"
topic: "Agent security"
draft: false
---

Picture a support agent that pulls up tickets and drafts replies. You know where it runs. Now ask which identity it uses when it calls the ticket system, and whether that identity can read a private project the agent has no reason to see.

That's the first pass. Pick one agent and go all the way through it.

## Start with the identity it actually uses

Open the running agent's configuration with its owner. Write down the runtime, the service identity and the sources that confirm them. If your staging and production agents share an identity, record both and work out which permissions each one actually needs.

Then check the permissions on the resource. A tool called "Look up ticket" sounds narrow. The credential under it might have access to every support queue, including the one with billing disputes.

## Decide who gets to make changes

List the actions the agent can take on its own. Put a person in the loop where a change would affect a customer or a system someone else relies on. For the ticket agent, that might mean letting it draft a reply while a support lead decides whether to send it.

Keep the evidence with the decision. A settings export and the name of the person who approved it give the next reviewer somewhere to start.

[See how Zasp finds agents with read-only access.](https://zasp.docs.buildwithfern.com/concepts/agentless-discovery)
