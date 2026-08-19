#!/usr/bin/env node
require('dotenv').config();
const { handler } = require('../src/dailyRunner');

const runDate = process.argv[2];

handler({ runDate })
  .then((summary) => {
    console.log('\n=== Summary ===');
    console.log(JSON.stringify(summary, null, 2));
    process.exit(0);
  })
  .catch((err) => {
    console.error('Runner failed:', err);
    process.exit(1);
  });
