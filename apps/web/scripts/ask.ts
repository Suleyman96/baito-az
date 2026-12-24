import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

/** Asks in the terminal. `hidden`: what is typed is not shown. */
export async function ask(question: string, { hidden = false } = {}) {
  // The hidden prompt is written here, because the silent output below would swallow it
  if (hidden) process.stdout.write(question);
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const terminal = createInterface({ input: process.stdin, output: hidden ? silent : process.stdout, terminal: true });
  const stopped = new AbortController();
  terminal.on("SIGINT", () => stopped.abort());
  try {
    return await terminal.question(hidden ? "" : question, { signal: stopped.signal });
  } catch {
    throw new Error("Stopped.");
  } finally {
    terminal.close();
    if (hidden) process.stdout.write("\n");
  }
}
