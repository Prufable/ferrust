/**
 * Puts dist online: replaces the gh-pages branch with one new commit, so the branch never grows.
 * Build first. GitHub Pages serves the branch at https://prufable.github.io/ferrust/.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';

for (const needed of ['dist/index.html', 'dist/pagefind/pagefind.js', 'dist/toolchain/dist/rustc.wasm.gz']) {
  if (!existsSync(needed))
    throw new Error(`${needed} is missing. Run npm run toolchain and npm run build first.`);
}
const text = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const remote = text('remote', 'get-url', 'origin');
const from = text('rev-parse', '--short', 'HEAD');
const git = (...args: string[]) => execFileSync('git', ['-C', 'dist', ...args], { stdio: 'inherit' });

rmSync('dist/.git', { recursive: true, force: true });
writeFileSync('dist/.nojekyll', '');
git('init', '-q', '-b', 'gh-pages');
git('config', 'user.name', text('config', 'user.name'));
git('config', 'user.email', text('config', 'user.email'));
git('add', '-A');
git('commit', '-q', '-m', `Site from ${from}`);
git('push', '-f', remote, 'gh-pages');
rmSync('dist/.git', { recursive: true, force: true });
