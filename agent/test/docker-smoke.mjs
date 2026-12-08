// Runs on the GitHub runner even in plan mode; no model, AoC or personal input.
import assert from 'node:assert/strict';
import {mkdtemp,chmod,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {config} from '../src/core.mjs';
import {execute,writeSource,testSolution,solve} from '../src/files.mjs';
const root=await mkdtemp(path.join(tmpdir(),'aoc-docker-'));
// The unprivileged container user must be able to traverse the mounted fixture.
await chmod(root,0o755);
try {
  assert.equal((await execute('docker',['pull',config.pythonImage],{timeout:180000})).code,0,'Python image must be available.');
  await writeSource(root,'src/main.py','import sys\nprint(sum(map(int, sys.stdin.read().split())) * int(sys.argv[2]))\n');
  await writeSource(root,'tests/test_solution.py',`import os
import unittest
class IsolationTest(unittest.TestCase):
    def test_isolation(self):
        self.assertEqual(os.getuid(), 65532)
        for key in ('ANTHROPIC_API_KEY', 'AOC_SESSION', 'GH_TOKEN', 'ACTIONS_ID_TOKEN_REQUEST_TOKEN'):
            self.assertNotIn(key, os.environ)
        with self.assertRaises(OSError):
            open('/app/forbidden.txt', 'w')
`);
  assert.equal((await testSolution(root)).passed,true,'Synthetic tests must run in the restricted container.');
  assert.equal(await solve(root,1,'4\n7\n'),'11');
  assert.equal(await solve(root,2,'4\n7\n'),'22');
  console.log('Docker isolation, tests, stdin and both CLI parts passed using synthetic input.');
} finally {await rm(root,{recursive:true,force:true});}
