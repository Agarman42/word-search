export const PLACEHOLDER_D1_DATABASE_ID = '00000000-0000-0000-0000-000000000000';

export function d1PlaceholderError(
  databaseId: string | null | undefined,
): 'd1_database_id_placeholder' | null {
  if (databaseId === PLACEHOLDER_D1_DATABASE_ID) return 'd1_database_id_placeholder';
  return null;
}

export function assessD1Wrangler(
  toml: string,
): 'd1_database_id_placeholder' | 'd1_database_id_mismatch' | 'd1_database_id_missing' | null {
  const binding = readTomlString(toml, 'database_id');
  const variable = readTomlString(toml, 'D1_DATABASE_ID');
  if (!binding || !variable) return 'd1_database_id_missing';
  if (d1PlaceholderError(binding) || d1PlaceholderError(variable)) return 'd1_database_id_placeholder';
  if (binding !== variable) return 'd1_database_id_mismatch';
  return null;
}

function readTomlString(toml: string, key: string): string | null {
  const match = new RegExp(`^${key}\\s*=\\s*"([^"]*)"`, 'm').exec(toml);
  return match?.[1] ?? null;
}
