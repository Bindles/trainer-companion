import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  inspectRelayKey,
  relayProjectLabel,
  resolveRelayDefault,
  validateRelayEndpoint,
  type RelayConfig,
  type RelayEndpoint,
  type RelaySource,
  type RelayValidation,
} from './relay-config';
import {
  clearRelayLocalOnly,
  clearStoredRelayEndpoint,
  readRelayLocalOnly,
  readStoredRelayEndpoint,
  writeRelayLocalOnly,
  writeStoredRelayEndpoint,
} from './relay-store';
import { forgetRelayClient, loadRelayClient, probeRelay, type RelayProbeResult } from './relay-client';

interface RelayContextValue {
  /** The stored endpoint is still being read on launch. */
  loading: boolean;
  config: RelayConfig | null;
  configured: boolean;
  /** The Realtime client for the current endpoint, once its chunk has loaded. */
  client: SupabaseClient | null;
  clientError: string | null;
  /** Validate and persist an endpoint on this device. */
  save: (url: string, key: string) => Promise<RelayValidation>;
  /** Open a real Realtime channel without changing the saved endpoint. */
  probe: (endpoint: RelayEndpoint) => Promise<RelayProbeResult>;
  /** Recreate the client connection after a channel error or timeout. */
  retry: () => void;
  /** A retry is loading a fresh client. */
  retrying: boolean;
  /** Remove the device endpoint; a build-time one becomes active again. */
  clear: () => Promise<void>;
  /** A build default exists, so local-only mode can be turned off. */
  defaultAvailable: boolean;
  /** The trainer chose to keep all social data on this device. */
  localOnly: boolean;
  /** Disable every relay, including the community default. */
  useLocalOnly: () => Promise<void>;
  /** Return from local-only mode to the build default. */
  useDefaultRelay: () => Promise<void>;
}

const RelayContext = createContext<RelayContextValue | null>(null);

export function RelayProvider({ children }: { children: React.ReactNode }) {
  const initial = resolveRelayDefault();
  const [endpoint, setEndpoint] = useState<RelayEndpoint | null>(initial?.endpoint ?? null);
  const [source, setSource] = useState<RelaySource | null>(initial?.source ?? null);
  const [loading, setLoading] = useState(true);
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [localOnly, setLocalOnly] = useState(false);
  const defaultAvailable = initial !== null;
  const [clientAttempt, setClientAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([readStoredRelayEndpoint(), readRelayLocalOnly()])
      .then(([stored, hidden]) => {
        if (!active) return;
        if (hidden) {
          forgetRelayClient();
          setEndpoint(null);
          setSource(null);
          setLocalOnly(true);
        } else if (stored) {
          // The build default may already have created a client. Drop it before
          // the device override takes over so two channels do not linger.
          forgetRelayClient();
          setEndpoint(stored);
          setSource('device');
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!endpoint) {
      setClient(null);
      setClientError(null);
      setRetrying(false);
      return;
    }
    let active = true;
    setClient(null);
    setClientError(null);
    void loadRelayClient(endpoint)
      .then((loaded) => {
        if (!active) return;
        setClient(loaded);
        setRetrying(false);
      })
      .catch((error) => {
        if (!active) return;
        setClientError(
          error instanceof Error ? error.message : 'The relay client could not be loaded.',
        );
        setRetrying(false);
      });
    return () => {
      active = false;
    };
  }, [endpoint, clientAttempt]);

  const retry = useCallback(() => {
    if (!endpoint || retrying) return;
    // Supabase keeps channels until their async teardown finishes. Drop the
    // cached client first so the retry cannot rejoin a closing channel topic.
    forgetRelayClient();
    setRetrying(true);
    setClientAttempt((attempt) => attempt + 1);
  }, [endpoint, retrying]);

  const save = useCallback(
    async (url: string, key: string): Promise<RelayValidation> => {
      const result = validateRelayEndpoint(url, key);
      if (!result.ok) return result;
      await writeStoredRelayEndpoint(result.endpoint);
      // Saving a custom project is an explicit opt-out of local-only mode.
      await clearRelayLocalOnly();
      forgetRelayClient();
      setLocalOnly(false);
      setEndpoint(result.endpoint);
      setSource('device');
      return result;
    },
    [],
  );

  const probe = useCallback(async (target: RelayEndpoint): Promise<RelayProbeResult> => {
    const result = validateRelayEndpoint(target.url, target.key);
    if (!result.ok) return { ok: false, error: result.error };
    return probeRelay(result.endpoint);
  }, []);

  const clear = useCallback(async () => {
    await clearStoredRelayEndpoint();
    forgetRelayClient();
    setLocalOnly(false);
    const fallback = resolveRelayDefault();
    setEndpoint(fallback?.endpoint ?? null);
    setSource(fallback?.source ?? null);
  }, []);

  const useLocalOnly = useCallback(async () => {
    await writeRelayLocalOnly();
    forgetRelayClient();
    setLocalOnly(true);
    setEndpoint(null);
    setSource(null);
  }, []);

  const useDefaultRelay = useCallback(async () => {
    await clearStoredRelayEndpoint();
    forgetRelayClient();
    setLocalOnly(false);
    const fallback = resolveRelayDefault();
    setEndpoint(fallback?.endpoint ?? null);
    setSource(fallback?.source ?? null);
  }, []);

  const keyKind = endpoint ? inspectRelayKey(endpoint.key).kind : 'unknown';
  const config: RelayConfig | null = endpoint
    ? {
        ...endpoint,
        source: source ?? 'device',
        project: relayProjectLabel(endpoint.url),
        keyKind: keyKind === 'publishable' ? 'publishable' : 'anon',
      }
    : null;

  const value: RelayContextValue = {
    loading,
    config,
    configured: config !== null,
    client,
    clientError,
    save,
    probe,
    retry,
    retrying,
    clear,
    defaultAvailable,
    localOnly,
    useLocalOnly,
    useDefaultRelay,
  };

  return <RelayContext.Provider value={value}>{children}</RelayContext.Provider>;
}

export function useRelay(): RelayContextValue {
  const value = useContext(RelayContext);
  if (!value) throw new Error('useRelay must be used inside RelayProvider');
  return value;
}
