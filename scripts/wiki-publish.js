/**
 * Публикация вики игрока: копирует Markdown-страницы из `docs/wiki/`
 * в репозиторий GitHub Wiki и пушит изменения.
 *
 * Использование:
 *   npm run wiki:publish            — опубликовать текущее состояние
 *   npm run wiki:publish -- --dry-run — показать, что изменится
 *
 * Скрипт не хранит токенов: вики-репозиторий доступен по SSH
 * (`git@github.com:<owner>/<repo>.wiki.git`). Если SSH не настроен,
 * push завершится ошибкой — это ожидаемо, а не повод переходить на HTTPS
 * с токеном в командной строке.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SOURCE = path.join(ROOT, 'docs', 'wiki');
const REMOTE = 'git@github.com:FirecYT/js-rogue-like.wiki.git';
const WORKTREE = path.join(os.tmpdir(), 'js-rogue-like-wiki-publish');
const DRY_RUN = process.argv.includes('--dry-run');

/** Запускает git и возвращает stdout. */
function git(args, cwd = WORKTREE, quiet = false) {
	return execFileSync('git', args, {
		cwd,
		encoding: 'utf8',
		stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit',
	});
}

/** Копирует страницы и картинки, не трогая служебные файлы git. */
function copyWiki() {
	const files = fs.readdirSync(SOURCE, { withFileTypes: true });
	let copied = 0;

	for (const entry of files) {
		if (entry.name.startsWith('.') || entry.name === 'images') continue;
		if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
		fs.copyFileSync(
			path.join(SOURCE, entry.name),
			path.join(WORKTREE, entry.name)
		);
		copied++;
	}

	const images = path.join(SOURCE, 'images');
	if (fs.existsSync(images)) {
		fs.mkdirSync(path.join(WORKTREE, 'images'), { recursive: true });
		for (const name of fs.readdirSync(images)) {
			const from = path.join(images, name);
			if (!fs.statSync(from).isFile()) continue;
			fs.copyFileSync(from, path.join(WORKTREE, 'images', name));
			copied++;
		}
	}

	return copied;
}

/** Удаляет страницы, которых больше нет в docs/wiki (кроме служебных). */
function removeStale() {
	const keep = new Set(fs.readdirSync(SOURCE).filter((f) => f.endsWith('.md')));
	for (const name of fs.readdirSync(WORKTREE)) {
		if (!name.endsWith('.md')) continue;
		if (keep.has(name)) continue;
		fs.unlinkSync(path.join(WORKTREE, name));
	}
}

function main() {
	if (!fs.existsSync(SOURCE)) {
		throw new Error(`Не найдена папка страниц: ${SOURCE}`);
	}

	if (fs.existsSync(path.join(WORKTREE, '.git'))) {
		git(['fetch', 'origin', 'master'], WORKTREE, true);
		git(['checkout', 'master'], WORKTREE, true);
		git(['reset', '--hard', 'origin/master'], WORKTREE, true);
	} else {
		fs.rmSync(WORKTREE, { recursive: true, force: true });
		console.log(`Клонирую вики в ${WORKTREE}`);
		git(['clone', REMOTE, WORKTREE], ROOT);
	}

	const copied = copyWiki();
	removeStale();

	const status = git(['status', '--porcelain'], WORKTREE, true).trim();
	if (!status) {
		console.log('Вики уже совпадает с docs/wiki — публиковать нечего.');
		return;
	}

	console.log(status);

	if (DRY_RUN) {
		console.log(`Dry run: ${copied} файлов подготовлено, push пропущен.`);
		return;
	}

	git(['add', '--all']);
	git([
		'commit',
		'-m',
		`wiki: обновление страниц (${new Date().toISOString().slice(0, 10)})`,
	]);
	git(['push', 'origin', 'master']);
	console.log('Вики опубликована.');
}

main();
