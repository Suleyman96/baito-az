const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];
const TEST_NAME = /_(e2e|test)$/;

/**
 * Throws unless `url` is a local PostgreSQL database whose name ends in _e2e or _test.
 * The tests delete all users and jobs, so a wrong address must stop them before they connect.
 */
export function assertTestDatabase(url: string | undefined): string {
  const refuse = (reason: string) => new Error(`Refusing to run the tests: ${reason}. DATABASE_URL must be a local database named *_e2e or *_test (see docs/testing.md).`);
  if (!url) throw refuse("DATABASE_URL is not set");

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw refuse("DATABASE_URL is not a valid address");
  }
  if (!/^postgres(ql)?:$/.test(parsed.protocol)) throw refuse("DATABASE_URL is not a PostgreSQL address");
  if (!LOCAL_HOSTS.includes(parsed.hostname)) throw refuse(`the database host "${parsed.hostname}" is not this computer`);
  const name = decodeURIComponent(parsed.pathname.slice(1));
  if (!TEST_NAME.test(name)) throw refuse(`"${name}" is not a test database name`);
  // Other parameters, such as ?host=, can send the connection somewhere else
  const extra = [...parsed.searchParams.keys()].find((key) => key !== "schema");
  if (extra) throw refuse(`the parameter "${extra}" is not allowed`);
  return url;
}
