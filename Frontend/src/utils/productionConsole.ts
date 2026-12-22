/**
 * Release builds: silence console.log / info / debug.
 *
 * In production these still cost a bridge/native write per call (some run on hot paths such as
 * call signalling) and land in the device log, where they exposed phone numbers and OTP codes.
 * console.warn / console.error stay on for crash and error diagnostics.
 *
 * Imported first in index.js so it applies before any other module runs.
 */
if (!__DEV__) {
  const noop = () => {};
  console.log = noop;
  console.info = noop;
  console.debug = noop;
}

export {};
