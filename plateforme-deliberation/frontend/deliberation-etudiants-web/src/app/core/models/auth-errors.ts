/**
 * Thrown when the account only has roles of the other client (the backend answers 403 WRONG_CLIENT):
 * jury roles use the Delibero mobile application, not the web platform (NFR-11).
 */
export class MobileOnlyAccountError extends Error {
  constructor() {
    super('MOBILE_ONLY');
  }
}
