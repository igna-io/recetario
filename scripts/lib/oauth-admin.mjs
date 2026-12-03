// Hosted GoTrue can return a bare array while auth-js spreads it into an object.
// Accept that observed shape as well as the documented { clients: [] } response.
export function oauthClientRows(data) {
  let rows;
  if (Array.isArray(data)) rows = data;
  else if (Array.isArray(data?.clients)) rows = data.clients;
  else if (data && typeof data === 'object') {
    const keys = Object.keys(data);
    if (keys.some(key => !/^\d+$/.test(key) && !['nextPage', 'lastPage', 'total', 'aud'].includes(key))) throw new Error('Unrecognized OAuth client list response.');
    rows = keys.filter(key => /^\d+$/.test(key)).sort((a, b) => Number(a) - Number(b)).map(key => data[key]);
  } else throw new Error('Missing OAuth client list response.');
  if (rows.some(row => typeof row?.client_id !== 'string' || typeof row?.client_name !== 'string')) throw new Error('Invalid OAuth client list entry.');
  return rows;
}
