import { exposureReviewSources, exposureReviewUseCases } from '../lib/exposure-review';

const homepageCopyFlag = 'zasp-homepage-copy';
const variantPattern = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const planSlugs = new Set(['free', 'startup', 'enterprise']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function loadConfig() {
  const response = await fetch('/analytics-config.json', {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) return;

  const config: unknown = await response.json();
  if (!isRecord(config)) return;

  const { projectKey, host } = config;
  if (typeof projectKey !== 'string' || !/^phc_[A-Za-z0-9_-]+$/.test(projectKey) ||
      typeof host !== 'string' || !URL.canParse(host)) return;

  const url = new URL(host);
  if (url.protocol !== 'https:' || host !== url.origin) return;
  return { projectKey, host };
}

function readText(value: unknown, maxLength: number) {
  if (typeof value !== 'string' || value.length > maxLength || /[<>\p{C}]/u.test(value)) return;
  return value.trim() || undefined;
}

function readCopy(payload: unknown) {
  if (!isRecord(payload) || Object.keys(payload).some(key => key !== 'headline' && key !== 'cta')) return;
  const headline = readText(payload.headline, 120);
  const cta = readText(payload.cta, 40);
  if ((Object.hasOwn(payload, 'headline') && !headline) || (Object.hasOwn(payload, 'cta') && !cta)) return;
  if (headline || cta) return { headline, cta };
}

async function startAnalytics() {
  if (!import.meta.env.PROD || location.hostname !== 'www.zasp.dev') return;

  const headline = document.querySelector<HTMLElement>('[data-homepage-headline]');
  const cta = document.querySelector<HTMLElement>('[data-homepage-cta]');
  const ctaLink = cta?.closest('a');
  const isHomepage = location.pathname === '/' && !!headline && !!cta && !!ctaLink;
  let copySettled = false;
  let variant: string | undefined;

  if (isHomepage) {
    ctaLink.addEventListener('click', () => {
      copySettled = true;
      capture('homepage_review_clicked', variant ? { variant } : {});
    });
  }

  const config = await loadConfig();
  if (!config) return;

  const { default: posthog } = await import('posthog-js');
  posthog.init(config.projectKey, {
    api_host: config.host,
    cookieless_mode: 'always',
    disable_persistence: true,
    person_profiles: 'never',
    autocapture: false,
    capture_pageview: true,
    capture_pageleave: false,
    capture_dead_clicks: false,
    capture_exceptions: false,
    capture_heatmaps: false,
    capture_performance: false,
    disable_session_recording: true,
    disable_surveys: true,
    disable_external_dependency_loading: true,
    advanced_disable_flags: !isHomepage,
    flag_keys: [homepageCopyFlag],
    save_campaign_params: false,
    save_referrer: false,
    property_denylist: ['$referrer', '$initial_referrer', '$initial_current_url', '$session_entry_url'],
    before_send: event => {
      if (typeof event.properties.$current_url === 'string') {
        event.properties.$current_url = location.origin + location.pathname;
      }
      return event;
    },
  });

  if (isHomepage) {
    posthog.onFeatureFlags((_flags, _variants, context) => {
      if (copySettled || context?.errorsLoading || performance.now() > 2_000) return;
      const assignment = posthog.getFeatureFlagResult(homepageCopyFlag, { send_event: false, fresh: true });
      const value = assignment?.variant;
      if (!assignment?.enabled || typeof value !== 'string' || !variantPattern.test(value)) return;

      if (value !== 'control') {
        const copy = readCopy(assignment.payload);
        if (!copy) return;
        if (copy.headline) headline.textContent = copy.headline;
        if (copy.cta) cta.textContent = copy.cta;
      }

      variant = value;
      copySettled = true;
      posthog.getFeatureFlagResult(homepageCopyFlag, { fresh: true });
    });
  }

  return posthog;
}

const analytics = startAnalytics().catch(() => undefined);

function capture(
  event: 'homepage_review_clicked' | 'early_access_submitted' | 'exposure_review_submitted',
  properties: Record<string, string>,
) {
  void analytics.then(posthog => posthog?.capture(event, properties)).catch(() => {});
}

export function captureExposureReviewSubmission(source: string | null, useCase: string | null) {
  if (source && Object.hasOwn(exposureReviewSources, source) && useCase && Object.hasOwn(exposureReviewUseCases, useCase)) {
    capture('exposure_review_submitted', { source, use_case: useCase });
  }
}

export function captureEarlyAccessSubmission(plan: string | null) {
  const properties: Record<string, string> = { source: 'early-access' };
  if (plan && planSlugs.has(plan)) properties.plan = plan;
  capture('early_access_submitted', properties);
}
