const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];
/** Parameters that cannot change which database is opened. Others, such as ?host=, can */
const HARMLESS_PARAMETERS = ["schema", "sslmode", "channel_binding", "connect_timeout", "pgbouncer", "connection_limit", "pool_timeout"];

/** `name`: "host/database", with the port when it is not the usual one. Never the user or the password */
export type DatabaseTarget = { name: string; database: string; local: boolean };

/**
 * Which database an address opens, for scripts that must not touch the wrong one. Throws when that is not certain.
 * The messages never contain the address, because it can hold a password.
 */
export function databaseTarget(url: string | undefined): DatabaseTarget {
  if (!url) throw new Error("DATABASE_URL is not set.");
  if (/\s/.test(url) || !URL.canParse(url)) throw new Error("DATABASE_URL is not a valid address.");
  const { protocol, hostname, port, pathname, searchParams } = new URL(url);
  if (!/^postgres(ql)?:$/.test(protocol)) throw new Error("DATABASE_URL is not a PostgreSQL address.");

  const host = hostname.toLowerCase();
  if (!/^([a-z0-9.-]+|\[[0-9a-f:.]+\])$/.test(host)) throw new Error("DATABASE_URL does not name one host.");
  const database = pathname.slice(1);
  if (!/^[\w.-]+$/.test(database)) throw new Error("DATABASE_URL does not name a database.");
  const unknown = [...searchParams.keys()].find((key) => !HARMLESS_PARAMETERS.includes(key));
  if (unknown !== undefined) throw new Error(`DATABASE_URL has a parameter that is not allowed here: "${unknown}".`);

  const address = port && port !== "5432" ? `${host}:${port}` : host;
  return { name: `${address}/${database}`, database, local: LOCAL_HOSTS.includes(host) };
}
