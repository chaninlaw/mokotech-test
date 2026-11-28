/** Permission attributes (ADR 0002). A user's effective set is their role preset plus per-user grants. */
export type Attribute =
  'deferral.request' | 'deferral.approve' | 'deferral.approve_over_limit';
