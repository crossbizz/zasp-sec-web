export const exposureReviewSources = {
  homepage: '/',
  'coding-agent-skills': '/solutions/use-cases/coding-agent-skills/',
  'runtime-protection': '/solutions/use-cases/runtime-protection/',
} as const;

export const exposureReviewUseCases = {
  'coding-agent-skills': 'Coding-agent skills and MCP add-ons',
  'runtime-protection': 'An agent tool action',
  'agent-discovery': 'Internal agent inventory',
  'security-regression': 'An agent release check',
  'code-to-cloud': 'A fix in a running workload',
  other: 'Something else',
} as const;

export const exposureReviewCampaignPattern = /^[\da-z][\da-z._-]{0,99}$/i;

export function exposureReviewCampaignFromUrl(value: string | null, origin: string): string {
  if (!value || !URL.canParse(value)) return '';
  const url = new URL(value);
  if (url.origin !== origin) return '';
  const campaign = url.searchParams.get('utm_campaign') ?? '';
  return exposureReviewCampaignPattern.test(campaign) ? campaign : '';
}
