#!/usr/bin/env node
/**
 * Ставит снапшот или стабильный релиз по договору из docs/process/versioning.md.
 *
 *   npm run release:snapshot
 *   npm run release:snapshot -- --dry-run
 *   npm run release:stable -- minor
 *   npm run release:stable -- patch
 *   npm run release:stable -- 1.2.0
 *
 * Скрипт проверяет ветку, чистое дерево, синхронность с origin, раздел
 * CHANGELOG.md, гоняет проверки, для v* бампает package.json, ставит
 * annotated-тег и пушит его. При любой ошибке тег и пуш не выполняются.
 */
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const [mode, argument] = args.filter((value) => value !== '--dry-run');
const lockFile = path.join(root, 'package-lock.json');

main();

/** Точка входа: snapshot или stable. */
function main() {
	switch (mode) {
		case 'snapshot':
			releaseSnapshot();
			break;
		case 'stable':
			releaseStable(argument);
			break;
		default:
			console.error(
				'Использование: node scripts/release.js <snapshot|stable> [major|minor|patch|X.Y.Z] [--dry-run]'
			);
			process.exit(1);
	}
}

/** Останавливает скрипт с понятным сообщением. */
function fail(message) {
	console.error(`\n✖ ${message}`);
	process.exit(1);
}

/** Выполняет git и возвращает stdout без переводов строк. */
function git(args_) {
	return execFileSync('git', args_, { cwd: root, encoding: 'utf8' }).trim();
}

/** Запускает команду с выводом в консоль и падает при ошибке. */
function run(command, commandArgs) {
	console.log(`\n▸ ${command} ${commandArgs.join(' ')}`);
	const result = spawnSync(command, commandArgs, {
		cwd: root,
		stdio: 'inherit',
		shell: process.platform === 'win32',
	});
	if (result.status !== 0) {
		fail(`${command} ${commandArgs.join(' ')} завершился с кодом ${result.status}`);
	}
}

/** Запускает git без shell: скобки и кавычки в сообщениях не ломают команду. */
function runGit(commandArgs) {
	console.log(`\n▸ git ${commandArgs.join(' ')}`);
	const result = spawnSync('git', commandArgs, {
		cwd: root,
		stdio: 'inherit',
	});
	if (result.status !== 0) {
		fail(`git ${commandArgs.join(' ')} завершился с кодом ${result.status}`);
	}
}

/** Ветка master, чистое дерево, HEAD совпадает с origin/master. */
function ensureRepoState() {
	const branch = git(['branch', '--show-current']);
	if (branch !== 'master') {
		fail(`Теги ставятся только с master, сейчас: ${branch || 'detached HEAD'}`);
	}
	if (git(['status', '--porcelain'])) {
		fail('Рабочее дерево не чистое: закоммитьте изменения');
	}
	git(['fetch', 'origin']);
	if (git(['rev-parse', 'HEAD']) !== git(['rev-parse', 'origin/master'])) {
		fail('master не совпадает с origin/master: сначала запушьте коммиты');
	}
}

/** Есть ли уже такой тег. */
function tagExists(tag) {
	return git(['tag', '--list', tag]) !== '';
}

/** Возвращает текст раздела `## <tag>` из CHANGELOG.md или падает. */
function readChangelogSection(tag) {
	const file = path.join(root, 'CHANGELOG.md');
	const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
	const start = lines.findIndex((line) => line.trim() === `## ${tag}`);
	if (start < 0) {
		fail(`В CHANGELOG.md нет раздела "## ${tag}": сначала опишите изменения`);
	}
	const body = [];
	for (let i = start + 1; i < lines.length; i++) {
		if (/^##\s/.test(lines[i])) break;
		body.push(lines[i]);
	}
	if (!body.join('\n').trim()) {
		fail(`Раздел "## ${tag}" в CHANGELOG.md пустой`);
	}
	return body.join('\n').trim();
}

/** Полный прогон проверок; для стабильного релиза ещё и архив. */
function runChecks({ stable }) {
	run('npx', ['tsc', '--noEmit']);
	run('npm', ['run', 'lint']);
	run('npm', ['test']);
	run('npm', ['run', 'build']);
	if (stable) run('npm', ['run', 'package']);
}

/** Следующий номер снапшота за сегодня по местному времени. */
function nextSnapshotTag(now = new Date()) {
	const pad = (value) => String(value).padStart(2, '0');
	const prefix = `p${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(
		now.getDate()
	)}.`;
	const tags = git(['tag', '--list', `${prefix}*`])
		.split(/\r?\n/)
		.filter(Boolean);
	const max = tags.reduce((acc, tag) => {
		const number = Number.parseInt(tag.slice(prefix.length), 10);
		return Number.isInteger(number) && number > acc ? number : acc;
	}, 0);
	return `${prefix}${max + 1}`;
}

/** Ставит annotated-тег. */
function createTag(tag, message) {
	git(['tag', '-a', tag, '-m', message]);
	console.log(`\n▸ git tag -a ${tag}`);
}

/** Читает текущую версию из package.json. */
function readPackageVersion() {
	return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
		.version;
}

/** Сравнивает версии X.Y.Z. */
function compareVersions(left, right) {
	const a = left.split('.').map(Number);
	const b = right.split('.').map(Number);
	for (let i = 0; i < 3; i++) {
		if (a[i] !== b[i]) return a[i] - b[i];
	}
	return 0;
}

/** major/minor/patch или явная версия; новая версия обязана быть выше. */
function resolveStableVersion(current, argument_) {
	const semver = /^v?(\d+)\.(\d+)\.(\d+)$/;
	const bump = argument_ || '';
	if (!['major', 'minor', 'patch'].includes(bump) && !semver.test(bump)) {
		fail(
			'Укажите версию: major, minor, patch или X.Y.Z (например 1.1.0)'
		);
	}
	let next = bump.replace(/^v/, '');
	if (['major', 'minor', 'patch'].includes(bump)) {
		const [major, minor, patch] = current.split('.').map(Number);
		next =
			bump === 'major'
				? `${major + 1}.0.0`
				: bump === 'minor'
					? `${major}.${minor + 1}.0`
					: `${major}.${minor}.${patch + 1}`;
	}
	if (compareVersions(next, current) <= 0) {
		fail(`Новая версия ${next} должна быть выше текущей ${current}`);
	}
	return next;
}

/** Пишет версию в package.json и, если есть, в package-lock.json. */
function writePackageVersion(version) {
	const packageFile = path.join(root, 'package.json');
	const pkg = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
	pkg.version = version;
	fs.writeFileSync(packageFile, `${JSON.stringify(pkg, null, 2)}\n`);

	if (fs.existsSync(lockFile)) {
		const lock = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
		lock.version = version;
		if (lock.packages && lock.packages['']) {
			lock.packages[''].version = version;
		}
		fs.writeFileSync(lockFile, `${JSON.stringify(lock, null, 2)}\n`);
	}
}

/** Снапшот: тег на HEAD, без изменения package.json. */
function releaseSnapshot() {
	ensureRepoState();
	const tag = nextSnapshotTag();
	if (tagExists(tag)) fail(`Тег ${tag} уже существует`);
	readChangelogSection(tag);

	console.log(`Снапшот: ${tag}`);
	runChecks({ stable: false });

	if (dryRun) {
		console.log(`\n[dry-run] ${tag} не создан и не запушен`);
		return;
	}

	createTag(tag, `Snapshot ${tag}`);
	runGit(['push', 'origin', tag]);
	console.log(
		`\n✔ ${tag} запушен: Release workflow соберёт pre-release. Пост в «Нейро девлог» — после проверки.`
	);
}

/** Стабильный релиз: бамп версии, коммит, тег, пуш. */
function releaseStable(argument_) {
	ensureRepoState();
	const current = readPackageVersion();
	const version = resolveStableVersion(current, argument_);
	const tag = `v${version}`;
	if (tagExists(tag)) fail(`Тег ${tag} уже существует`);
	readChangelogSection(tag);

	console.log(`Релиз: ${tag} (текущая версия ${current})`);
	runChecks({ stable: true });

	if (dryRun) {
		console.log(`\n[dry-run] ${tag} не создан и не запушен`);
		return;
	}

	writePackageVersion(version);
	const files = ['package.json'];
	if (fs.existsSync(lockFile)) files.push('package-lock.json');
	runGit(['add', ...files]);
	runGit(['commit', '-m', `chore(release): ${tag}`]);
	createTag(tag, `Release ${tag}`);
	runGit(['push', 'origin', 'HEAD', tag]);
	console.log(
		`\n✔ ${tag} запушен: Release workflow соберёт стабильный релиз. Пост в «Нейро девлог» — после проверки.`
	);
}
