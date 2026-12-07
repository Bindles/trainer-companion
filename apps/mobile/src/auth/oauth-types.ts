export type OAuthBrowserResult =
  | { type: 'success'; url: string }
  | { type: 'cancel' }
  | { type: 'error'; message: string };
