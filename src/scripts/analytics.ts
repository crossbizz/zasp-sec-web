import { exposureReviewSources, exposureReviewUseCases } from '../lib/exposure-review';

const homepageCopyFlag = 'zasp-homepage-copy';
const variantPattern = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const planSlugs = new Set(['free', 'startup', 'enterprise']);
const consentKey = 'zasp-website-analytics-choice';
const safeSessionEntryProperties = new Set(['$session_entry_host', '$session_entry_pathname', '$session_entry_referring_domain']);
const webVitalNames = ['LCP', 'CLS', 'FCP', 'INP'] as const;

type Consent = 'accepted' | 'declined';
type AnalyticsClient = typeof import('posthog-js')['default'];
type AnalyticsConfig = { projectKey: string; host: string };

let consent: Consent | undefined;
let consentRevision = 0;
let analytics: AnalyticsClient | undefined;
let starting: Promise<void> | undefined;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function loadConfig(): Promise<AnalyticsConfig | undefined> {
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

function watchHomepageCopy() {
  const headline = document.querySelector<HTMLElement>('[data-homepage-headline]');
  const cta = document.querySelector<HTMLElement>('[data-homepage-cta]');
  const ctaLink = cta?.closest('a');
  if (location.pathname !== '/' || !headline || !cta || !ctaLink) return;
  let copySettled = false;
  let variant: string | undefined;

  ctaLink.addEventListener('click', () => {
    copySettled = true;
    capture('homepage_review_clicked', variant ? { variant } : {});
  });

  return (posthog: AnalyticsClient) => {
    posthog.onFeatureFlags((_flags, _variants, context) => {
      if (consent !== 'accepted' || copySettled || context?.errorsLoading || performance.now() > 2_000) return;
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
  };
}

function beginCapturing(posthog: AnalyticsClient) {
  posthog.opt_in_capturing({ captureEventName: false });
  posthog.capture('$pageview');
}

async function startAnalytics(config: AnalyticsConfig, applyHomepageCopy: ReturnType<typeof watchHomepageCopy>) {
  const [{ default: posthog }, webVitals] = await Promise.all([
    import('posthog-js'),
    import('posthog-js/dist/web-vitals').catch(() => undefined),
  ]);
  if (consent !== 'accepted') return;

  const useProxy = config.host === 'https://us.i.posthog.com';
  posthog.init(config.projectKey, {
    api_host: useProxy ? `${location.origin}/edge/events` : config.host,
    ...(useProxy && { ui_host: 'https://us.posthog.com' }),
    persistence: 'cookie',
    cross_subdomain_cookie: false,
    secure_cookie: true,
    opt_out_persistence_by_default: true,
    request_batching: false,
    person_profiles: 'never',
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: true,
    capture_dead_clicks: false,
    capture_exceptions: false,
    capture_heatmaps: false,
    capture_performance: webVitals ? {
      network_timing: false,
      web_vitals: true,
      web_vitals_attribution: false,
    } : false,
    disable_session_recording: true,
    disable_surveys: true,
    disable_external_dependency_loading: true,
    advanced_disable_flags: !applyHomepageCopy,
    flag_keys: [homepageCopyFlag],
    save_campaign_params: false,
    save_referrer: false,
    disable_capture_url_hashes: true,
    mask_personal_data_properties: true,
    custom_personal_data_properties: [...new URLSearchParams(location.search).keys()],
    property_denylist: ['$referrer', '$initial_referrer', '$initial_current_url', 'ph_keyword'],
    before_send: event => {
      if (!event || consent !== 'accepted') return null;
      const pageUrl = location.origin + location.pathname;
      event.properties.$geoip_disable = false;
      for (const key of Object.keys(event.properties)) {
        if (key.startsWith('$session_entry_') && !safeSessionEntryProperties.has(key)) {
          delete event.properties[key];
        }
      }
      if (typeof event.properties.$current_url === 'string') {
        event.properties.$current_url = pageUrl;
      }
      if (event.event === '$web_vitals') {
        for (const name of webVitalNames) {
          const metric = event.properties[`$web_vitals_${name}_event`];
          if (!isRecord(metric)) continue;
          metric.$current_url = pageUrl;
          delete metric.navigationURL;
          delete metric.attribution;
        }
      }
      return event;
    },
  });

  analytics = posthog;
  beginCapturing(posthog);
  applyHomepageCopy?.(posthog);
}

function readConsent() {
  try {
    const choice = localStorage.getItem(consentKey);
    if (choice === 'accepted' || choice === 'declined') return choice;
  } catch {
    // The site can honor the choice for the current page if storage is unavailable.
  }
}

async function configureAnalytics() {
  if (!import.meta.env.PROD || location.hostname !== 'www.zasp.dev') return;

  const panel = document.querySelector<HTMLElement>('[data-analytics-consent]');
  const settings = document.querySelector<HTMLButtonElement>('[data-analytics-settings]');
  if (!panel || !settings) return;

  const applyHomepageCopy = watchHomepageCopy();
  const config = await loadConfig();
  if (!config) return;

  const updateConsent = (choice: Consent | undefined) => {
    if (consent === choice) return;
    consent = choice;
    consentRevision++;
    if (choice !== 'accepted') {
      analytics?.opt_out_capturing();
    } else if (analytics) {
      beginCapturing(analytics);
    } else {
      starting ??= startAnalytics(config, applyHomepageCopy)
        .catch(() => {})
        .finally(() => { starting = undefined; });
    }
  };

  const storedChoice = readConsent();
  updateConsent(storedChoice);
  panel.hidden = storedChoice !== undefined;
  settings.hidden = false;

  let restoreFocus = false;
  settings.addEventListener('click', () => {
    restoreFocus = true;
    panel.hidden = false;
    panel.querySelector('h2')?.focus();
  });
  panel.querySelectorAll<HTMLButtonElement>('[data-analytics-choice]').forEach(button => {
    button.addEventListener('click', () => {
      const choice = button.dataset.analyticsChoice;
      if (choice !== 'accepted' && choice !== 'declined') return;
      try {
        localStorage.setItem(consentKey, choice);
      } catch {
        // Apply the choice for this page when storage is unavailable.
      }
      panel.hidden = true;
      if (restoreFocus) settings.focus();
      restoreFocus = false;
      updateConsent(choice);
    });
  });
  window.addEventListener('storage', event => {
    if (event.key !== consentKey && event.key !== null) return;
    const choice = readConsent();
    panel.hidden = choice !== undefined;
    updateConsent(choice);
  });
}

void configureAnalytics().catch(() => {});

function capture(
  event: 'homepage_review_clicked' | 'early_access_submitted' | 'exposure_review_submitted',
  properties: Record<string, string>,
) {
  if (consent !== 'accepted') return;
  const revision = consentRevision;
  void Promise.resolve(starting).then(() => {
    if (consent === 'accepted' && revision === consentRevision) analytics?.capture(event, properties);
  }).catch(() => {});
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
