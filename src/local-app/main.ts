/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { createLocalServer } from './server';

function readPort(): number {
  const index = process.argv.indexOf('--port');
  const raw = index >= 0 ? process.argv[index + 1] : process.env.PORT;
  const port = raw ? Number(raw) : 3998;
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
    throw new Error(`Invalid port: ${raw}`);
  }
  return port;
}

const port = readPort();
const server = createLocalServer();

server.listen(port, () => {
  console.log(`AI Engineering Coach local app listening on http://localhost:${port}`);
});
