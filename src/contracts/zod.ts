import { z } from 'zod';

// Zod is faster when it can write code as it runs, and tries to find out whether it may. The
// content security policy forbids that in the browser. Set here, before any schema is made.
if (typeof window !== 'undefined') z.config({ jitless: true });

export { z };
