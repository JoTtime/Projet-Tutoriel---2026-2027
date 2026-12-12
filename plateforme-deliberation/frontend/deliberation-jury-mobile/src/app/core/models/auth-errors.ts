/**
 * Thrown when the account has no jury role (the backend answers 403 WRONG_CLIENT): administrators,
 * academic officers and auditors use the web platform, not the mobile application (NFR-11).
 */
export class WebOnlyAccountError extends Error {
  constructor() {
    super('WEB_ONLY');
  }
}
