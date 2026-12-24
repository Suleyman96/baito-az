const { getDefaultConfig } = require("expo/metro-config");
const http = require("node:http");
const https = require("node:https");
const path = require("node:path");

const config = getDefaultConfig(__dirname);

/** Files a released app must never contain: the tests' sample jobs and the contract's example answers */
const developmentOnly = [
  path.join(__dirname, "src/test") + path.sep,
  path.join(__dirname, "../../packages/contracts/src/examples") + path.sep,
];

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolved = context.resolveRequest(context, moduleName, platform);
  const isDevelopmentOnly =
    resolved.type === "sourceFile" && developmentOnly.some((folder) => resolved.filePath.startsWith(folder));
  if (isDevelopmentOnly && !context.dev) {
    throw new Error(`${moduleName} is for development only, but ${context.originModulePath} puts it into a release.`);
  }
  return resolved;
};

/**
 * Development only: Metro passes /api requests on to the website's server. So the browser sees one address
 * and needs no cross-origin permission from the API, and a phone needs to reach only Metro.
 */
const apiServer = new URL(process.env.API_PROXY_TARGET ?? "http://localhost:3000");

function passOnToApi(request, response) {
  const { request: send } = apiServer.protocol === "https:" ? https : http;
  const { origin, cookie, referer, ...headers } = request.headers;
  const passed = send(
    new URL(request.url, apiServer),
    { method: request.method, headers: { ...headers, host: apiServer.host } },
    (answer) => {
      response.writeHead(answer.statusCode, answer.headers);
      answer.pipe(response);
    },
  );
  // Closing the connection looks to the app like a server that cannot be reached, which is what happened
  passed.on("error", () => response.destroy());
  request.pipe(passed);
}

config.server.enhanceMiddleware = (metroMiddleware) => (request, response, next) =>
  request.url.startsWith("/api/") ? passOnToApi(request, response) : metroMiddleware(request, response, next);

module.exports = config;
