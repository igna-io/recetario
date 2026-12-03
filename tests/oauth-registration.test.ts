import { describe, expect, it } from 'vitest';
import { registrationAudience, assertExistingRegistration } from '../scripts/lib/oauth-registration.mjs';

describe('manual OAuth registration preserves installation boundaries', () => {
  const origin = 'https://recipes.example';
  const audience = `${origin}/api/mcp`;
  it('requires setup and rejects a different origin before registration', () => {
    expect(() => registrationAudience(null, origin)).toThrow('Provision the household');
    expect(() => registrationAudience({ mcp_audience: 'https://other.example/api/mcp' }, origin)).toThrow('differs');
    expect(registrationAudience({ mcp_audience: audience }, origin)).toBe(audience);
  });
  it('rejects disabled clients and clients assigned to another resource', () => {
    expect(() => assertExistingRegistration({ audience, active: false }, audience)).toThrow('disabled');
    expect(() => assertExistingRegistration({ audience: 'https://other.example/api/mcp', active: true }, audience)).toThrow('different');
    expect(() => assertExistingRegistration({ audience, active: true }, audience)).not.toThrow();
    expect(() => assertExistingRegistration(null, audience)).not.toThrow();
  });
});
