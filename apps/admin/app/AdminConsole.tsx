'use client';

import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { Catalogue, Form, Move, RaidBoss } from '@pt/engine';

type Tab = 'overview' | 'forms' | 'moves' | 'bosses' | 'sources' | 'queue';
type OverrideKey = `form:${string}` | `move:${string}` | `boss:${string}`;
type Override = Record<string, unknown>;

const STORAGE_KEY = 'trainer-companion-admin-overrides:v1';

interface BundleValidation {
  bundleVersion: string;
  generatedAt: string;
  errors: string[];
}

export default function AdminConsole({
  bundle,
  validation,
}: {
  bundle: Catalogue;
  validation: BundleValidation;
}) {
  const validationErrors = validation.errors;
  const [tab, setTab] = useState<Tab>('overview');
  const [query, setQuery] = useState('');
  const [overrides, setOverrides] = useState<Record<OverrideKey, Override>>({});
  const [selected, setSelected] = useState<OverrideKey | null>(null);
  const deferred = useDeferredValue(query);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setOverrides(JSON.parse(raw));
    } catch {
      // an admin with a broken localStorage still gets the read-only view
    }
  }, []);

  const persist = (next: Record<OverrideKey, Override>) => {
    setOverrides(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // export is the durable path
    }
  };

  const forms = useMemo(() => {
    const needle = deferred.trim().toLowerCase();
    if (!needle) return bundle.forms.slice(0, 250);
    return bundle.forms
      .filter((form) =>
        `${form.id} ${form.nameEn} ${form.nameJa} #${form.dex}`.toLowerCase().includes(needle),
      )
      .slice(0, 250);
  }, [bundle.forms, deferred]);

  const moves = useMemo(() => {
    const needle = deferred.trim().toLowerCase();
    if (!needle) return bundle.moves.slice(0, 250);
    return bundle.moves
      .filter((move) => `${move.id} ${move.name} ${move.type}`.toLowerCase().includes(needle))
      .slice(0, 250);
  }, [bundle.moves, deferred]);

  const bosses = useMemo(() => {
    const needle = deferred.trim().toLowerCase();
    if (!needle) return bundle.bosses;
    return bundle.bosses.filter((boss) => `${boss.id} ${boss.formId} ${boss.kind} ${boss.tier}`.toLowerCase().includes(needle));
  }, [bundle.bosses, deferred]);

  const selectedEntity = useMemo(() => {
    if (!selected) return null;
    const [kind, id] = selected.split(':') as ['form' | 'move' | 'boss', string];
    if (kind === 'form') return bundle.forms.find((f) => f.id === id) ?? null;
    if (kind === 'move') return bundle.moves.find((m) => m.id === id) ?? null;
    return bundle.bosses.find((b) => b.id === id) ?? null;
  }, [bundle, selected]);

  const exportOverrides = () => {
    const payload = {
      format: 'trainer-companion-overrides',
      version: 1,
      generatedAt: new Date().toISOString(),
      bundleVersion: bundle.meta.version,
      overrides,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `overrides-${bundle.meta.version}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const saveOverride = (key: OverrideKey, patch: Override) => {
    persist({ ...overrides, [key]: { ...(overrides[key] ?? {}), ...patch } });
    setSelected(null);
  };

  return (
    <main>
      <header className="top">
        <div>
          <p className="eyebrow">Internal · local-only</p>
          <h1>Trainer Companion data console</h1>
          <p className="muted">
            Bundle <strong>{bundle.meta.version}</strong> · built {new Date(bundle.meta.builtAt).toLocaleString()} ·{' '}
            {bundle.meta.sampleRotation ? 'sample rotation · ' : ''}
            {bundle.forms.length.toLocaleString()} forms · {bundle.moves.length} moves · {bundle.bosses.length} bosses
          </p>
        </div>
        <div className={validationErrors.length === 0 ? 'status ok' : 'status bad'}>
          {validationErrors.length === 0 ? 'Bundle valid' : `${validationErrors.length} validation errors`}
        </div>
      </header>

      <nav className="tabs">
        {(
          [
            ['overview', 'Overview'],
            ['forms', 'Forms'],
            ['moves', 'Moves'],
            ['bosses', 'Raids'],
            ['sources', 'Sources'],
            ['queue', 'Queue'],
          ] as Array<[Tab, string]>
        ).map(([value, label]) => (
          <button key={value} className={tab === value ? 'tab active' : 'tab'} onClick={() => { setTab(value); setQuery(''); }}>
            {label}
          </button>
        ))}
        <span className="spacer" />
        <button className="button" onClick={exportOverrides} disabled={Object.keys(overrides).length === 0}>
          Export overrides ({Object.keys(overrides).length})
        </button>
      </nav>

      {tab !== 'overview' && tab !== 'sources' && tab !== 'queue' ? (
        <input
          className="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={tab === 'forms' ? 'Search id, English or Japanese name, dex…' : tab === 'moves' ? 'Search move id, name or type…' : 'Search boss id, form, tier or kind…'}
        />
      ) : null}

      {tab === 'overview' ? (
        <section className="grid">
          <article className="card">
            <h2>Bundle health</h2>
            <p className="muted">Validated {new Date(validation.generatedAt).toLocaleString()} against {validation.bundleVersion}.</p>
            {validationErrors.length === 0 ? (
              <p className="good">Every form reference, move reference, boss moveset and event link resolved.</p>
            ) : (
              <ul className="errors">
                {validationErrors.slice(0, 30).map((error) => <li key={error}>{error}</li>)}
              </ul>
            )}
            <h3>Counts</h3>
            <table>
              <tbody>
                {Object.entries(bundle.meta.counts).map(([key, value]) => (
                  <tr key={key}><td>{key}</td><td className="num">{value.toLocaleString()}</td></tr>
                ))}
              </tbody>
            </table>
          </article>
          <article className="card">
            <h2>What this tool is for</h2>
            <p className="muted">
              Data QA on the exact bundle the app imports, and a reviewable override file when a Japanese name,
              a base stat or a raid window is wrong. It does not edit the published bundle: export the overrides
              and open a change against <code>packages/data/fixtures</code>.
            </p>
            <p className="muted">
              The raid queue is phase two. This console does not pretend to moderate a queue it is not connected to.
            </p>
            <h3>Rules</h3>
            <ul className="muted">
              <li>Never edit a Pokémon that the engine has already validated without re-running the bundle tests.</li>
              <li>An override is a proposal, not a publish. The JSON is the audit trail.</li>
              <li>No screenshots, accounts or collection data are available here.</li>
            </ul>
          </article>
        </section>
      ) : null}

      {tab === 'forms' ? (
        <EntityTable
          rows={forms}
          selected={selected}
          overrides={overrides}
          kind="form"
          onSelect={(id) => setSelected(`form:${id}`)}
          columns={[
            ['Dex', (form) => `#${form.dex}`],
            ['Form', (form) => form.nameEn],
            ['日本語', (form) => form.nameJa],
            ['Types', (form) => [form.type1, form.type2].filter(Boolean).join(' / ')],
            ['Stats', (form) => `${form.base.atk}/${form.base.def}/${form.base.sta}`],
            ['Moves', (form) => `${form.fastMoves.length}F · ${form.chargedMoves.length}C`],
          ]}
        />
      ) : null}

      {tab === 'moves' ? (
        <EntityTable
          rows={moves}
          selected={selected}
          overrides={overrides}
          kind="move"
          onSelect={(id) => setSelected(`move:${id}`)}
          columns={[
            ['Move', (move) => move.name],
            ['Type', (move) => move.type],
            ['Kind', (move) => (move.isFast ? 'Fast' : 'Charged')],
            ['Power', (move) => String(move.power)],
            ['Duration', (move) => `${move.durationMs} ms`],
            ['Energy', (move) => String(move.energyDelta)],
          ]}
        />
      ) : null}

      {tab === 'bosses' ? (
        <EntityTable
          rows={bosses}
          selected={selected}
          overrides={overrides}
          kind="boss"
          onSelect={(id) => setSelected(`boss:${id}`)}
          columns={[
            ['Boss', (boss) => boss.id],
            ['Form', (boss) => boss.formId],
            ['Tier / kind', (boss) => `${boss.tier} · ${boss.kind}`],
            ['CP / HP', (boss) => `${boss.bossCp} / ${boss.bossHp}`],
            ['Movesets', (boss) => String(boss.movesets.length)],
            ['Window', (boss) => `${new Date(boss.startsAt).toLocaleDateString()} → ${new Date(boss.endsAt).toLocaleDateString()}`],
          ]}
        />
      ) : null}

      {tab === 'sources' ? (
        <section className="grid">
          <article className="card">
            <h2>Source freshness</h2>
            <table>
              <thead><tr><th>Source</th><th>Status</th><th>Records</th><th>Fetched</th></tr></thead>
              <tbody>
                {bundle.meta.sources.map((source) => (
                  <tr key={source.id}>
                    <td>{source.label}</td>
                    <td className={source.status === 'ok' ? 'good' : 'bad'}>{source.status}</td>
                    <td className="num">{source.recordCount.toLocaleString()}</td>
                    <td>{source.fetchedAt ? new Date(source.fetchedAt).toLocaleString() : 'never'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted">Freshness threshold in the app is six hours. A stale bundle pauses live countdown and beatable claims; the curated sample rotation is labelled as sample.</p>
          </article>
          <article className="card">
            <h2>Publish checklist</h2>
            <ol className="muted">
              <li>Run <code>npm run ingest</code> against the upstream sources.</li>
              <li>Run <code>npm test</code> and <code>npm run typecheck</code>.</li>
              <li>Review the bundle changelog and the diff of <code>fixtures/</code>.</li>
              <li>Publish the JSON and <code>meta.json</code> to the versioned CDN path.</li>
              <li>Point the app’s bundle URL at the new version; keep the old one for rollback.</li>
            </ol>
          </article>
        </section>
      ) : null}

      {tab === 'queue' ? (
        <section className="card empty">
          <h2>Raid queue</h2>
          <p className="muted">
            Phase two. The queue needs the Hono service and Postgres; this static console has no credentials and
            no write path. It intentionally shows no sample queue, so nobody mistakes demo rows for live moderation.
          </p>
          <p className="muted">
            When the service exists, the queue view should show reports by age, reporter reputation, screenshot hash
            and the boss/room it refers to, with hide and ban actions audited to an operator id.
          </p>
        </section>
      ) : null}

      {selected && selectedEntity ? (
        <Editor
          entityKey={selected}
          entity={selectedEntity}
          existing={overrides[selected]}
          onClose={() => setSelected(null)}
          onSave={(patch) => saveOverride(selected, patch)}
        />
      ) : null}
    </main>
  );
}

function EntityTable<T>({
  rows,
  columns,
  selected,
  overrides,
  kind,
  onSelect,
}: {
  rows: T[];
  columns: Array<[string, (row: T) => string]>;
  selected: OverrideKey | null;
  overrides: Record<string, Override>;
  kind: 'form' | 'move' | 'boss';
  onSelect: (id: string) => void;
}) {
  const getId = (row: T): string => {
    const value = (row as { id?: string }).id;
    return value ?? '';
  };
  return (
    <section className="card table-wrap">
      <p className="muted">{rows.length} rows shown{rows.length === 250 ? ' (capped at 250; narrow the search)' : ''}</p>
      <table>
        <thead>
          <tr>{columns.map(([label]) => <th key={label}>{label}</th>)}<th /></tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const id = getId(row);
            const key = `${kind}:${id}`;
            return (
              <tr key={id} className={selected === key ? 'row active' : 'row'} onClick={() => onSelect(id)}>
                {columns.map(([label, render]) => <td key={label}>{render(row)}</td>)}
                <td>{overrides[key] ? <span className="pill">override</span> : null}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function Editor({
  entityKey,
  entity,
  existing,
  onClose,
  onSave,
}: {
  entityKey: OverrideKey;
  entity: Form | Move | RaidBoss;
  existing?: Override;
  onClose: () => void;
  onSave: (patch: Override) => void;
}) {
  const kind = entityKey.split(':')[0];
  const [patch, setPatch] = useState<Override>(() => ({ ...(existing ?? {}) }));

  const set = (field: string, value: unknown) => setPatch((prev) => ({ ...prev, [field]: value }));

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(event) => event.stopPropagation()}>
        <p className="eyebrow">{kind} override</p>
        <h2>{entityKey.split(':')[1]}</h2>
        <p className="muted">Only fields you change are included. Export the file for review; nothing here publishes.</p>

        {kind === 'form' ? (
          <>
            <Field label="English name" value={String(patch.nameEn ?? (entity as Form).nameEn)} onChange={(v) => set('nameEn', v)} />
            <Field label="Japanese name" value={String(patch.nameJa ?? (entity as Form).nameJa)} onChange={(v) => set('nameJa', v)} />
            <Field label="ATK" value={String(patch.atk ?? (entity as Form).base.atk)} onChange={(v) => set('atk', Number(v))} numeric />
            <Field label="DEF" value={String(patch.def ?? (entity as Form).base.def)} onChange={(v) => set('def', Number(v))} numeric />
            <Field label="STA" value={String(patch.sta ?? (entity as Form).base.sta)} onChange={(v) => set('sta', Number(v))} numeric />
          </>
        ) : null}

        {kind === 'move' ? (
          <>
            <Field label="Name" value={String(patch.name ?? (entity as Move).name)} onChange={(v) => set('name', v)} />
            <Field label="Power" value={String(patch.power ?? (entity as Move).power)} onChange={(v) => set('power', Number(v))} numeric />
            <Field label="Duration ms" value={String(patch.durationMs ?? (entity as Move).durationMs)} onChange={(v) => set('durationMs', Number(v))} numeric />
            <Field label="Energy delta" value={String(patch.energyDelta ?? (entity as Move).energyDelta)} onChange={(v) => set('energyDelta', Number(v))} numeric />
          </>
        ) : null}

        {kind === 'boss' ? (
          <>
            <Field label="Boss CP" value={String(patch.bossCp ?? (entity as RaidBoss).bossCp)} onChange={(v) => set('bossCp', Number(v))} numeric />
            <Field label="Boss HP" value={String(patch.bossHp ?? (entity as RaidBoss).bossHp)} onChange={(v) => set('bossHp', Number(v))} numeric />
            <Field label="Boss ATK" value={String(patch.bossAtk ?? (entity as RaidBoss).bossAtk)} onChange={(v) => set('bossAtk', Number(v))} numeric />
            <Field label="Boss DEF" value={String(patch.bossDef ?? (entity as RaidBoss).bossDef)} onChange={(v) => set('bossDef', Number(v))} numeric />
          </>
        ) : null}

        <div className="actions">
          <button className="button" onClick={onClose}>Cancel</button>
          <button className="button primary" onClick={() => onSave(patch)}>Save override</button>
        </div>
      </aside>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  numeric,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  numeric?: boolean;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input value={value} inputMode={numeric ? 'numeric' : 'text'} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
