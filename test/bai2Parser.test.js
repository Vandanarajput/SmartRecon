const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const BAI2Parser = require('../src/bai2Parser');

test('parses header record 01', () => {
  const buf = fs.readFileSync(path.join(__dirname, 'fixtures/sample.bai'));
  const result = BAI2Parser.parse(buf);
  assert.equal(result.header.senderId, 'BANKID');
  assert.equal(result.header.receiverId, 'SMARTRECON');
  assert.equal(result.header.fileCreationDate, '260807');
});

test('parses one account with closing balance in dollars', () => {
  const buf = fs.readFileSync(path.join(__dirname, 'fixtures/sample.bai'));
  const result = BAI2Parser.parse(buf);
  assert.equal(result.accounts.length, 1);
  const acct = result.accounts[0];
  assert.equal(acct.accountNumber, '123456789');
  assert.equal(acct.currency, 'USD');
  assert.equal(acct.closingBalance, 1438300.50);
});

test('parses credit and outstanding-check transactions', () => {
  const buf = fs.readFileSync(path.join(__dirname, 'fixtures/sample.bai'));
  const result = BAI2Parser.parse(buf);
  const txns = result.accounts[0].transactions;
  assert.equal(txns.length, 2);
  assert.equal(txns[0].isCredit, true);
  assert.equal(txns[0].amount, 500);
  assert.equal(txns[1].isCredit, false);
  assert.equal(txns[1].checkNumber, '4082');
});

test('amountToNumber handles null, empty, trailing slash', () => {
  assert.equal(BAI2Parser.amountToNumber(null), 0);
  assert.equal(BAI2Parser.amountToNumber(''), 0);
  assert.equal(BAI2Parser.amountToNumber('12345'), 123.45);
  assert.equal(BAI2Parser.amountToNumber('12345/'), 123.45);
});
