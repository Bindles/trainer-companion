/**
 * Web bundle shim for @supabase/functions-js.
 *
 * Edge Functions are not used by the app. The umbrella client only creates a
 * FunctionsClient from a lazy getter, so these stand ins keep exports valid
 * without shipping the unused Functions SDK.
 */
export const FunctionRegion = {};

export class FunctionsError extends Error {
  constructor(message, status, context) {
    super(message);
    this.name = 'FunctionsError';
    this.status = status;
    this.context = context;
  }
}

export class FunctionsFetchError extends FunctionsError {}
export class FunctionsHttpError extends FunctionsError {}
export class FunctionsRelayError extends FunctionsError {}

export class FunctionsClient {
  constructor() {}
}
