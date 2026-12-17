import { createClient, readConfig } from '@muse/contracts';

// Local diagnostics only. Never pass application secrets to the transport.
const config = readConfig(process.env);
const client = createClient(config);
console.log(await client.status());
