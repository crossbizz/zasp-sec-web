const docs = "https://zasp.docs.buildwithfern.com";

interface SolutionExample {
  title: string;
  scope: string;
  rows: { label: string; text: string }[];
  followUp?: string;
  link?: { label: string; href: string };
}

interface SolutionPage {
  slug: string;
  label: string;
  title: string;
  description: string;
  sections: { heading: string; text: string; example?: SolutionExample }[];
  reference: { label: string; href: string };
  exposureReview?: "coding-agent-skills" | "runtime-protection";
}

interface SolutionCategory {
  slug: string;
  label: string;
  title: string;
  description: string;
  pages: SolutionPage[];
}

export const solutionCategories: SolutionCategory[] = [
  {
    slug: "use-cases",
    label: "Use cases",
    title: "Start with the risk in front of you",
    description: "Find agents, review the tools they can call, protect what they send, and follow code fixes into production.",
    pages: [
      {
        slug: "agent-discovery",
        label: "Agent discovery",
        title: "Find the agents that never made the inventory",
        description: "Use read-only connections to find declared and unmanaged AI agents, then check what each agent can reach.",
        sections: [
          {
            heading: "Start with one source",
            text: "Connect a cloud account, cluster, repository source, identity provider, or supported SaaS platform. Zasp checks provider records and discovery signals, including model calls recorded by supported audit logs. The agent's detail shows how it was found.",
          },
          {
            heading: "Follow the access",
            text: "Look up the agent's identity, tools and reachable resources. An unexpected permission is easier to review when you can see which role grants it and where it leads.",
          },
          {
            heading: "See what the source could read",
            text: "A sync records gaps when a permission is missing or a log source is unavailable. Review those gaps before relying on the inventory for an access review.",
          },
        ],
        reference: { label: "Agentless discovery and signals", href: `${docs}/concepts/agentless-discovery` },
      },
      {
        slug: "mcp-governance",
        label: "MCP governance",
        title: "Know which MCP servers your agents trust",
        description: "Review the Model Context Protocol servers each agent uses and decide which ones can handle live tool calls.",
        sections: [
          {
            heading: "Find servers across sources",
            text: "Zasp reads MCP configurations in GitHub and checks supported cloud and runtime sources. Open a server record to see its host or command, which agents use it, and the tool names Zasp could read.",
          },
          {
            heading: "Record a decision for each server",
            text: "Mark a server approved or blocked in the registry. Its decision applies to the host wherever Zasp finds it. Leave unfamiliar servers unapproved while someone reviews their access.",
          },
          {
            heading: "Apply the decision to live traffic",
            text: "When you route remote MCP traffic through the hosted gateway, it refuses blocked servers. You can also filter which tools an agent sees and inspect tool inputs and outputs against your guardrail policy.",
          },
        ],
        reference: { label: "MCP governance in the docs", href: `${docs}/concepts/mcp-governance` },
      },
      {
        slug: "coding-agent-skills",
        label: "Coding-agent skills",
        title: "Which version of that skill did you review?",
        description: "Rolling out Claude Code or Codex? If you're on Developer Platform or Product Security, start with one skill. Get a digest for the exact copy you review.",
        exposureReview: "coding-agent-skills",
        sections: [
          {
            heading: "Start with the copy on your laptop",
            text: "Use a source build of zaspctl to scan one selected skill offline. The scanner reads the bundle's files and records a manifest digest when the scan is complete. You can preview the findings-only submission before sharing. Package names, filenames, and source stay on the device.",
            example: {
              title: "Sample findings-only report",
              scope: "Synthetic example for a local source build. One ticket-helper project skill on one device. Digests are shortened here.",
              rows: [
                { label: "Scan coverage", text: "Complete" },
                { label: "Manifest digest", text: "sha256:129df0e1…" },
                { label: "Static finding", text: "dependency.unpinned × 1" },
              ],
              followUp: "The local scan flags a dependency declared as ^1.2.0. Pin it to an approved version and rescan. The edited copy gets its own digest, sha256:74b92ea6…",
            },
          },
          {
            heading: "Check what the MCP config declares",
            text: "A selected Claude Code project's .mcp.json can show the servers it declares. If a skill depends on a server, open the tool list separately and check what its identity can do. The local scan gives you the files in scope. Live tool access needs its own review.",
          },
          {
            heading: "Bring one skill or tool config",
            text: "Name the coding agent, the skill you want reviewed, and where your team plans to use it. If an MCP server is involved, tell us what it does. Already ran a scan? Bring its findings-only preview.",
          },
        ],
        reference: { label: "How to review an MCP server", href: "/blog/how-to-review-an-mcp-server/" },
      },
      {
        slug: "code-to-cloud",
        label: "Code to cloud",
        title: "Check that a code fix reached production",
        description: "Assess a selected revision, group repeated findings, and confirm a deployed fix with current workload evidence.",
        sections: [
          {
            heading: "Start with a commit",
            text: "Assess a GitHub revision for leaked secrets and vulnerable npm dependencies. With the required configuration, you can also add Go and Dockerfile checks or bring signed findings and software bills of materials from CI.",
          },
          {
            heading: "Give the reviewer something concrete",
            text: "A finding group brings repeated issues together. Its individual occurrences keep their affected locations and evidence, so an engineer can review the right files, revision, and proposed change.",
          },
          {
            heading: "Read back the running workload",
            text: "For an image change, Zasp checks which eligible workload instances are running the replacement digest. A merged pull request records progress. Verification stays pending until current evidence covers the affected scope.",
          },
        ],
        reference: { label: "Code-to-cloud guide", href: `${docs}/code-to-cloud` },
      },
      {
        slug: "runtime-protection",
        label: "Runtime protection",
        title: "Put a guardrail on one tool call",
        description: "Pick a tool your agent can call. Check where policy applies, what decision it records, and what actually changed in the target system.",
        exposureReview: "runtime-protection",
        sections: [
          {
            heading: "Start with one routed tool",
            text: "Pick one supported remote MCP tool that your agent calls through the hosted gateway. Zasp checks whether policy permits the tool and records the outcome and any matched rule IDs. Scope the review to calls you can verify pass through that route.",
          },
          {
            heading: "The address stays put",
            text: "A signed-in caller asks where their order is. Then they ask to send it somewhere else.",
            example: {
              title: "Simulated voice-agent decisions",
              scope: "In this example the application requires a fresh identity check for an address change.",
              rows: [
                { label: "Look up delivery status", text: "Allowed. Read-only access for this order." },
                { label: "Change delivery address", text: "Paused pending identity verification." },
              ],
              link: { label: "Try the simulated voice-agent audit", href: "/resources/voice-agent-audit/" },
            },
          },
          {
            heading: "Bring the call you'd like to check",
            text: "Bring the tool name, what the agent should be allowed to do, and how it calls the tool. If you use Zasp Firewall inside a Python or Node.js app, we can review the call at the supported hook it reaches. To verify the effect of a write, bring a way to read back the target record.",
          },
        ],
        reference: { label: "Guardrails and the hosted gateway", href: `${docs}/concepts/guardrails-and-gateway` },
      },
    ],
  },
  {
    slug: "industries",
    label: "Industries",
    title: "Secure the agents your teams actually use",
    description: "A developer assistant, a financial operations agent, and a care support tool have different jobs. Start with the data and tools each one needs.",
    pages: [
      {
        slug: "software-and-saas",
        label: "Software and SaaS",
        title: "Ship AI features without losing track of access",
        description: "Connect repositories and workloads to review how AI features are built, what their agents can access, and which fixes reached production.",
        sections: [
          {
            heading: "Put one AI feature under review",
            text: "Pick a customer-facing assistant or an internal developer tool. Check the app's repository, its cloud identity and the tools it can call. The picture gets clearer as you connect the relevant sources and review any gaps.",
          },
          {
            heading: "Keep a record an engineer can use",
            text: "Give the team an affected revision or running image digest to work from. When the next release rolls out, use current workload evidence to check whether the affected instances picked up the change.",
          },
        ],
        reference: { label: "Supported integrations", href: `${docs}/integrations/overview` },
      },
      {
        slug: "financial-services",
        label: "Financial services",
        title: "Keep a close watch on agents with write access",
        description: "Review the identities and tools behind AI assistants that handle financial workflows or sensitive account data.",
        sections: [
          {
            heading: "Check what a role grants",
            text: "An operations assistant might read a case and update a record through different tools. Inspect the agent's grants and reachable resources so the owner can review which write permissions it needs.",
          },
          {
            heading: "Give a reviewer the evidence",
            text: "Use findings and their supporting records to explain access decisions. For MCP traffic routed through the hosted gateway, keep a decision record that leaves the request and response text out.",
          },
        ],
        reference: { label: "Read more about findings and evidence", href: `${docs}/concepts/findings-and-frameworks` },
      },
      {
        slug: "healthcare",
        label: "Healthcare",
        title: "Trace what AI assistants can read and send",
        description: "Review access for AI assistants in healthcare workflows and collect product evidence for your security team.",
        sections: [
          {
            heading: "Follow the workflow",
            text: "Start with an internal documentation assistant or a patient support workflow. Check which tools each agent uses, what its identity can read, and where it sends model requests.",
          },
          {
            heading: "Review policy and evidence together",
            text: "Use guardrails to act on supported sensitive-data matches in model traffic. In Compliance, review the available HIPAA evidence groups for the selected environment and take the relevant records into your control review.",
          },
        ],
        reference: { label: "Read about compliance evidence", href: `${docs}/concepts/compliance` },
      },
    ],
  },
  {
    slug: "compliance",
    label: "Compliance",
    title: "Bring evidence to your AI control review",
    description: "Review the findings, approvals and verification records you can access. Pull the records for one control or look at the history of a single agent.",
    pages: [
      {
        slug: "soc-2",
        label: "SOC 2 Security",
        title: "Collect dated evidence for a SOC 2 Security review",
        description: "Review product evidence by control and capture a snapshot of the assets, findings, and gaps for a defined period where exports are enabled.",
        sections: [
          {
            heading: "Check evidence freshness",
            text: "Open the SOC 2 Security evidence view in your environment. Check which product records are available, when they were observed, and which ones a reviewer needs to follow up.",
          },
          {
            heading: "Capture a review period",
            text: "Where period evidence is enabled, enter the start date and the first date outside the period in UTC. The snapshot records assessed assets, available findings, exceptions, owners, and gaps. Include those gaps in the review so you can explain the scope.",
          },
        ],
        reference: { label: "Code-to-cloud period evidence", href: `${docs}/concepts/compliance#code-to-cloud-period-evidence` },
      },
      {
        slug: "hipaa",
        label: "HIPAA",
        title: "Gather product records for a HIPAA review",
        description: "Use the HIPAA evidence view to find the product records available in your selected environment.",
        sections: [
          {
            heading: "Start with the evidence groups",
            text: "Zasp has five HIPAA product evidence groups. The audit review group, for example, points to audit records for the environment you selected. Check the freshness of each record before using it in a review.",
          },
          {
            heading: "Keep the review scoped",
            text: "Use Framework coverage to look up the published entries and inspect any mapped and verified evidence. Your assessor determines which records apply and whether they satisfy the control.",
          },
        ],
        reference: { label: "HIPAA evidence in the docs", href: `${docs}/concepts/findings-and-frameworks#frameworks` },
      },
      {
        slug: "nist-ai-rmf",
        label: "NIST AI RMF",
        title: "Connect agent findings to NIST AI RMF",
        description: "Find mapped observations across Govern, Map, Measure, and Manage and follow each one back to its evidence.",
        sections: [
          {
            heading: "Review a finding in context",
            text: "A finding can link to a reviewed NIST AI RMF reference. If a production agent has no recorded owner, open the supporting observation so a reviewer can check where responsibility belongs.",
          },
          {
            heading: "See where evidence is missing",
            text: "Framework coverage lists the NIST AI RMF 1.0 Core subcategories for the selected edition. Open an entry to see its applicability and whether it has any mapped evidence in your environment.",
          },
        ],
        reference: { label: "How Zasp maps findings to frameworks", href: `${docs}/concepts/findings-and-frameworks#frameworks` },
      },
      {
        slug: "iso-42001",
        label: "ISO/IEC 42001",
        title: "Take agent posture evidence into an ISO/IEC 42001 review",
        description: "See which product findings have reviewed ISO/IEC 42001 references and open the evidence behind them.",
        sections: [
          {
            heading: "Look up a mapped control",
            text: "The Evidence controls view shows where a Zasp finding rule maps to an ISO/IEC 42001 control. Read the matched observation and the reasoning behind its finding before handing the record to a reviewer.",
          },
          {
            heading: "Include the agent's history",
            text: "An agent evidence pack can hold the discovery records, findings, approvals, and test history available to your account. Use it to answer questions about one agent during the assessment.",
          },
        ],
        reference: { label: "Agent evidence packs", href: `${docs}/concepts/compliance#evidence-pack` },
      },
      {
        slug: "eu-ai-act",
        label: "EU AI Act",
        title: "Find mapped evidence for an EU AI Act review",
        description: "Browse the indexed articles for a selected edition and inspect the Zasp findings linked to reviewed entries.",
        sections: [
          {
            heading: "Check the edition first",
            text: "Choose the EU AI Act edition in Framework coverage. The catalog indexes article headings. Open an entry for the source, applicability, and any evidence Zasp has mapped in the selected environment.",
          },
          {
            heading: "Follow the finding back to its source",
            text: "A mapped rule can point you to an agent or workload record for review. Include the source and its observation date so your assessment team can decide what the record supports.",
          },
        ],
        reference: { label: "Framework coverage in the docs", href: `${docs}/concepts/compliance#frameworks` },
      },
    ],
  },
];
