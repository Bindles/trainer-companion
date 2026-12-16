/**
 * Web bundle shim for @supabase/storage-js.
 *
 * The app uses Supabase only for Auth, PostgREST cloud backups and Realtime
 * chat. The umbrella client still constructs a storage client; this tiny stand
 * in keeps the constructor valid without shipping the unused Storage SDK.
 */
export class StorageApiError extends Error {
  constructor(message, status, statusCode) {
    super(message);
    this.name = 'StorageApiError';
    this.status = status;
    this.statusCode = statusCode;
  }
}

export class StorageClient {
  constructor() {}
}
