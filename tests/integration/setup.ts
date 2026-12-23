try {
  process.loadEnvFile();
} catch {
  // CI sets the variables directly.
}
