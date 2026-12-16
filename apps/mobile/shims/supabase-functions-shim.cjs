/**
 * Native bundle shim for @supabase/functions-js.
 *
 * Edge Functions are not used by the app. The umbrella client only creates a
 * FunctionsClient from a lazy getter, so these CommonJS stand ins keep exports
 * valid without shipping the unused Functions SDK. Keep in step with
 * supabase-functions-shim.mjs.
 */
const FunctionRegion = {};

class FunctionsError extends Error {
  constructor(message, status, context) {
    super(message);
    this.name = 'FunctionsError';
    this.status = status;
    this.context = context;
  }
}

class FunctionsFetchError extends FunctionsError {}
class FunctionsHttpError extends FunctionsError {}
class FunctionsRelayError extends FunctionsError {}

class FunctionsClient {
  constructor() {}
}

module.exports = {
  FunctionRegion,
  FunctionsClient,
  FunctionsError,
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
};
