import {test} from 'node:test';
import assert from 'node:assert/strict';
import {usernameValid,passwordValid,cleanText,inviteValid} from '../validation.js';
test('username constraints',()=>{assert.equal(usernameValid('demo_user'),true);assert.equal(usernameValid('a b'),false);assert.equal(usernameValid('ab'),false)});
test('password byte length',()=>{assert.equal(passwordValid('example-pass'),true);assert.equal(passwordValid('short'),false);assert.equal(passwordValid('é'.repeat(40)),false)});
test('text validation',()=>{assert.equal(cleanText('  hello  ',5),'hello');assert.equal(cleanText('   ',10),null);assert.equal(cleanText('123456',5),null);assert.equal(cleanText({},5),null)});
test('invite validation',()=>{assert.equal(inviteValid('a'.repeat(24)),true);assert.equal(inviteValid('x'.repeat(24)),false)});
