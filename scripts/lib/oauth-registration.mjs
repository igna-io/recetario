export function registrationAudience(settings, origin) {
  const audience = `${origin}/api/mcp`;
  if (!settings) throw new Error('Provision the household before registering a manual MCP client.');
  if (settings.mcp_audience !== audience) throw new Error('APP_ORIGIN differs from the existing MCP resource. Resolve the installation configuration before registering.');
  return audience;
}

export function assertExistingRegistration(registered, audience) {
  if (registered && registered.audience !== audience) throw new Error('This OAuth client belongs to a different MCP resource. Resolve the client configuration explicitly.');
  if (registered && !registered.active) throw new Error('This OAuth client is disabled. Registration does not reactivate disabled clients.');
}
