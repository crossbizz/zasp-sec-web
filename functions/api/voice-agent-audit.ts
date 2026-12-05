import { handleSubmission, type FormEnv } from "../_shared/submissions";

export const onRequest: PagesFunction<FormEnv> = ({ request, env }) =>
  handleSubmission(request, env.WAITLIST_DB, "voice-agent-audit");
