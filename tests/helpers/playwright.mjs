// Shared Playwright test helpers (internal tooling, never published).

export async function blockExternalRequests(context, baseURL) {
  await context.route('**/*', route =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort()
  );
}

export function attachErrorGuards(page) {
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', err => pageErrors.push(err.message));
  return { consoleErrors, pageErrors };
}
