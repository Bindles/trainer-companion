import { describe, expect, it } from 'vitest';
import {
  DELETION_SUBJECT,
  SUPPORT_EMAIL,
  deletionRequestMailto,
  deletionSteps,
  localExportFileName,
} from '../src/account-lifecycle';

function decodeMailto(url: string): { subject: string; body: string } {
  const parsed = new URL(url);
  expect(parsed.protocol).toBe('mailto:');
  expect(parsed.pathname).toBe(SUPPORT_EMAIL);
  return {
    subject: parsed.searchParams.get('subject') ?? '',
    body: parsed.searchParams.get('body') ?? '',
  };
}

describe('deletionRequestMailto', () => {
  it('builds a complete, encoded request for a signed-in trainer', () => {
    const url = deletionRequestMailto({
      id: 'user-123',
      email: 'trainer@example.com',
      provider: 'google',
      name: 'Rosa',
    });
    expect(url.startsWith(`mailto:${SUPPORT_EMAIL}?`)).toBe(true);
    const { subject, body } = decodeMailto(url);
    expect(subject).toBe(DELETION_SUBJECT);
    expect(body).toContain('Provider: Google');
    expect(body).toContain('Account ID: user-123');
    expect(body).toContain('Email: trainer@example.com');
    expect(body).toContain('Please keep my local collection on this device');
    expect(body).toContain('cannot delete it from this device');
  });

  it('omits missing fields instead of printing null or undefined', () => {
    const { body } = decodeMailto(
      deletionRequestMailto({ id: '', email: null, provider: 'unknown' }),
    );
    expect(body).toContain('Provider: Trainer ID');
    expect(body).not.toContain('Account ID:');
    expect(body).not.toContain('Email:');
    expect(body).not.toMatch(/null|undefined/i);
    expect(body).toContain('Please keep my local collection on this device');
  });

  it('still builds a usable request without a profile', () => {
    const { subject, body } = decodeMailto(deletionRequestMailto(null));
    expect(subject).toBe(DELETION_SUBJECT);
    expect(body).toContain('Provider: Unknown');
    expect(body).toContain('Please keep my local collection on this device');
    expect(body).not.toMatch(/null|undefined/i);
  });

  it('encodes special characters and caps the body', () => {
    const noisyId = `${'x'.repeat(300)}\n\rsecond line`;
    const { body } = decodeMailto(
      deletionRequestMailto({
        id: noisyId,
        email: 'a&b+c@example.com',
        provider: 'github',
      }),
    );
    expect(body).toContain('Email: a&b+c@example.com');
    expect(body).toContain('Account ID: xxx');
    expect(body).not.toContain('second line');
    expect(body.length).toBeLessThanOrEqual(1_400);
    expect(body).not.toMatch(/[\u0000-\u0008]/);
  });
});

describe('deletionSteps', () => {
  it('lists the lifecycle in the only safe order', () => {
    expect(deletionSteps().map((step) => step.id)).toEqual([
      'export',
      'backups',
      'sessions',
      'identity',
      'device',
    ]);
  });

  it('has EN and JA copy for every step', () => {
    for (const step of deletionSteps()) {
      expect(step.labelEn.trim().length).toBeGreaterThan(0);
      expect(step.labelJa.trim().length).toBeGreaterThan(0);
      expect(step.detailEn.trim().length).toBeGreaterThan(0);
      expect(step.detailJa.trim().length).toBeGreaterThan(0);
      expect(step.labelEn).not.toBe(step.labelJa);
    }
  });

  it('says the client cannot delete the identity', () => {
    const identity = deletionSteps().find((step) => step.id === 'identity');
    expect(identity?.detailEn).toMatch(/cannot delete the identity from the client/i);
    expect(identity?.detailJa).toContain('クライアントからは身元を削除できません');
  });
});

describe('localExportFileName', () => {
  it('uses a UTC date with zero padding', () => {
    expect(localExportFileName(new Date(Date.UTC(2026, 0, 2, 23, 59)))).toBe(
      'trainer-companion-2026-01-02.json',
    );
  });

  it('falls back to the epoch for an invalid date', () => {
    expect(localExportFileName(new Date(Number.NaN))).toBe('trainer-companion-1970-01-01.json');
  });
});
