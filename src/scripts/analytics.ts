const projectKey = import.meta.env.PUBLIC_POSTHOG_KEY;
if (import.meta.env.PROD && projectKey && location.hostname === 'www.zasp.dev') {
  void import('posthog-js').then(({ default: posthog }) => {
    posthog.init(projectKey, {
      api_host: import.meta.env.PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com',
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
      advanced_disable_feature_flags: true,
    });
  }).catch(() => {});
}
