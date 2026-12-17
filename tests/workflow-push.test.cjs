// Execute only extracted retry logic with fake git/sleep functions. No real git or network.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/main.yml'), 'utf8');
const blocks = [...workflow.matchAll(/            pushed=false\n[\s\S]*?            fi\n            echo "✅[^\n]+/g)].map(m=>m[0]);
test('both publishing jobs use an explicit bounded success guard without force',()=>{
  assert.equal(blocks.length,2);assert.doesNotMatch(blocks.join('\n'),/--force|reset --hard/);
});
for(const [idx,block] of blocks.entries()) {
  for(const succeedsOn of [1,5,99]) test(`job ${idx+1}: mocked push success on attempt ${succeedsOn}`,()=>{
    const stub=`attempt=0\npython3() { return 0; }\ngit() { if [ "$1" = pull ]; then attempt=$((attempt+1)); return 0; elif [ "$1" = push ]; then echo "ATTEMPT:$attempt"; [ "$attempt" -ge ${succeedsOn} ]; else return 0; fi; }\nsleep() { :; }\n`;
    const result=spawnSync('bash',['-e','-c',stub+block],{encoding:'utf8'});
    assert.equal(result.status,succeedsOn<=5?0:1);
    assert.equal((result.stdout.match(/ATTEMPT:/g)||[]).length,Math.min(succeedsOn,5));
    if(succeedsOn>5){assert.match(result.stdout,/::error::/);assert.doesNotMatch(result.stdout,/✅/);}else assert.match(result.stdout,/✅/);
  });
  test(`job ${idx+1}: rebase conflicts fail instead of pretending to publish`,()=>{
    const stub='git() { if [ "$1" = pull ]; then return 1; elif [ "$1" = push ]; then echo UNEXPECTED_PUSH; return 0; else return 0; fi; }\nsleep() { :; }\n';
    const result=spawnSync('bash',['-e','-c',stub+block],{encoding:'utf8'});
    assert.equal(result.status,1);assert.doesNotMatch(result.stdout,/UNEXPECTED_PUSH|✅/);
  });
}
test('daily job regenerates and checks rebased catalog before pushing',()=>{
  const block=blocks[1];
  assert.ok(block.indexOf('git pull --rebase')<block.indexOf('python3 scripts/generate_surf_tips.py'));
  assert.ok(block.indexOf('python3 scripts/generate_surf_tips.py --check')<block.indexOf('git push origin'));
  const stub='git() { if [ "$1" = push ]; then echo UNEXPECTED_PUSH; fi; return 0; }\npython3() { return 1; }\nsleep() { :; }\n';
  const result=spawnSync('bash',['-e','-c',stub+block],{encoding:'utf8'});
  assert.equal(result.status,1);assert.doesNotMatch(result.stdout,/UNEXPECTED_PUSH|✅/);assert.match(result.stdout,/nothing was pushed/);
});

for (const failedGenerator of ['daily_tip', 'generate_content', 'eco_board_agent', 'smart_generator', 'layout_optimizer']) {
  test(`daily job never pushes when rebased ${failedGenerator} fails`, () => {
    const stub = `git() { if [ "$1" = push ]; then echo UNEXPECTED_PUSH; fi; return 0; }\npython3() { if [ "$1" = "scripts/${failedGenerator}.py" ]; then return 1; fi; return 0; }\nsleep() { :; }\n`;
    const result = spawnSync('bash', ['-e', '-c', stub + blocks[1]], {encoding:'utf8'});
    assert.equal(result.status, 1);
    assert.doesNotMatch(result.stdout, /UNEXPECTED_PUSH|✅/);
    assert.match(result.stdout, /Editorial generation failed/);
  });
}
test('daily job never pushes when generated evidence regression fails after rebase', () => {
  const stub = 'git() { if [ "$1" = push ]; then echo UNEXPECTED_PUSH; fi; return 0; }\npython3() { if [ "$1" = -B ]; then return 1; fi; return 0; }\nsleep() { :; }\n';
  const result = spawnSync('bash', ['-e', '-c', stub + blocks[1]], {encoding:'utf8'});
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stdout, /UNEXPECTED_PUSH|✅/);
  assert.match(result.stdout, /Generated editorial checks failed/);
});

const os = require('node:os');
const auditWorkflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/link-audit.yml'), 'utf8');
const auditBlock = auditWorkflow.match(/^        run: \|\n((?: {10}[^\n]*\n)+)      - name: Warn if broken links found$/m)?.[1]
  .replace(/^ {10}/gm, '');
const reports = ['docs/generated/link-audit-dashboard.html', 'docs/generated/link-audit.json'];

test('link audit protects main and keeps the broken-link warning', () => {
  assert.match(auditWorkflow, /if: github\.ref == 'refs\/heads\/main'/);
  assert.doesNotMatch(auditBlock, /--force|reset --hard/);
  assert.match(auditBlock, /python3 scripts\/link_checker\.py --index index\.html/);
  assert.match(auditWorkflow, /if: steps\.audit\.outputs\.broken_count != '0'/);
  assert.match(auditWorkflow, /::warning::.*links quebrados/);
});

for (const [scenario, races, checks, success] of [
  ['normal', 0, 1, true],
  ['main advances before push', 1, 2, true],
  ['main advances on all attempts', 3, 3, false],
  ['push denied without a main update', 0, 1, false],
  ['checker fails', 0, 0, false],
]) {
  test('link audit: ' + scenario, () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'asf-audit-workflow-'));
    try {
      const gitPath = spawnSync('bash', ['-c', 'command -v git'], {encoding:'utf8'}).stdout.trim();
      const remote = path.join(temp, 'origin.git'), run = path.join(temp, 'run'), writer = path.join(temp, 'other');
      const git = (...args) => {
        const result = spawnSync(gitPath, args, {cwd:temp,encoding:'utf8'});
        assert.equal(result.status, 0, result.stderr);
        return result.stdout.trim();
      };
      git('init', '--bare', '--initial-branch=main', remote);
      git('clone', remote, writer);
      git('-C', writer, 'config', 'user.name', 'Audit fixture');
      git('-C', writer, 'config', 'user.email', 'fixture@example.com');
      fs.writeFileSync(path.join(writer, 'index.html'), 'baseline\n');
      git('-C', writer, 'add', 'index.html');
      git('-C', writer, 'commit', '-m', 'Base revision');
      git('-C', writer, 'push', 'origin', 'main');
      git('clone', remote, run);
      const outputs = path.join(temp, 'outputs');
      const fake = [
        'count=0',
        'sleep() { :; }',
        'python3() {',
        '  [[ "$*" == "scripts/link_checker.py --index index.html" ]] || return 89',
        '  [[ "$SCENARIO" != "checker fails" ]] || return 90',
        '  echo "CHECK:$(cat index.html)"',
        '  mkdir -p docs/generated',
        '  cat index.html > docs/generated/link-audit.json',
        '  cat index.html > docs/generated/link-audit-dashboard.html',
        '  echo must-not-be-staged > unrelated.txt',
        '  [[ $(cat index.html) == baseline ]] && value=0 || value=2',
        '  echo "broken_count=$value" >> "$GITHUB_OUTPUT"',
        '}',
        'git() {',
        '  if [[ "$1" == push ]]; then',
        '    count=$((count+1))',
        '    echo "PUSH:$count"',
        '    [[ "$*" == "push origin HEAD:refs/heads/main" ]] || return 91',
        '    [[ "$SCENARIO" != "push denied without a main update" ]] || return 92',
        '    if ((count <= RACES)); then',
        '      "$REAL_GIT" -C "$WRITER" pull --ff-only origin main',
        '      echo "new-$count" > "$WRITER/index.html"',
        '      "$REAL_GIT" -C "$WRITER" add index.html',
        '      "$REAL_GIT" -C "$WRITER" commit -m "Advancing main $count"',
        '      "$REAL_GIT" -C "$WRITER" push origin main',
        '    fi',
        '  fi',
        '  "$REAL_GIT" "$@"',
        '}',
      ].join('\n') + '\n';
      const result = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', fake + auditBlock], {
        cwd:run, encoding:'utf8', env:{...process.env, REAL_GIT:gitPath, WRITER:writer,
          SCENARIO:scenario, RACES:String(races), GITHUB_OUTPUT:outputs},
      });
      assert.equal(result.status, success ? 0 : scenario === 'checker fails' ? 90 : 1, result.stderr + result.stdout);
      assert.equal((result.stdout.match(/CHECK:/g) || []).length, checks, result.stdout);
      assert.equal((result.stdout.match(/PUSH:/g) || []).length, checks, result.stdout);
      const tree = git('--git-dir', remote, 'ls-tree', '-r', '--name-only', 'main').split('\n');
      if (success) {
        assert.deepEqual(tree, [...reports, 'index.html']);
        for (const file of reports) assert.equal(git('--git-dir', remote, 'show', 'main:' + file), races ? 'new-1' : 'baseline');
        assert.equal(fs.readFileSync(outputs, 'utf8').trim().split('\n').at(-1), races ? 'broken_count=2' : 'broken_count=0');
        if (races) {
          assert.match(result.stdout, /CHECK:baseline[\s\S]*CHECK:new-1/);
          assert.match(result.stderr, /non-fast-forward|fetch first/);
          assert.equal(git('--git-dir', remote, 'log', '-3', '--pretty=%s', 'main').split('\n')[1], 'Advancing main 1');
        }
      } else {
        assert.deepEqual(tree, ['index.html'], 'A failed job must not publish any report or unrelated file');
        if (races) {
          assert.match(result.stdout, /::error::Main kept changing/);
          assert.equal(git('--git-dir', remote, 'show', 'main:index.html'), 'new-3');
        } else if (checks) assert.match(result.stdout, /::error::Link audit push failed without a concurrent main update/);
      }
    } finally {
      fs.rmSync(temp, {recursive:true,force:true});
    }
  });
}
