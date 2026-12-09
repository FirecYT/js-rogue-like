const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const buildFile = path.join(root, 'build', 'index.js');
const outDir = path.join(root, 'release');
const appDir = path.join(outDir, 'js-rogue-like');

if (!fs.existsSync(buildFile)) {
	console.error('Нет build/index.js. Сначала выполните: npm run build');
	process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(path.join(appDir, 'build'), { recursive: true });

fs.copyFileSync(path.join(root, 'index.html'), path.join(appDir, 'index.html'));
fs.copyFileSync(buildFile, path.join(appDir, 'build', 'index.js'));
for (const assets of ['images', 'audio']) {
	fs.cpSync(path.join(root, assets), path.join(appDir, assets), {
		recursive: true,
	});
}

for (const name of ['LICENSE', 'README.md']) {
	const source = path.join(root, name);
	if (fs.existsSync(source)) {
		fs.copyFileSync(source, path.join(appDir, name));
	}
}

fs.writeFileSync(
	path.join(appDir, 'КАК-ИГРАТЬ.txt'),
	[
		'js-rogue-like',
		'',
		'1. Распакуйте архив в любую папку.',
		'2. Откройте index.html двойным щелчком в браузере.',
		'',
		'Если браузер блокирует запуск с file://, запустите локальный сервер:',
		'  npx serve .',
		'или',
		'  python -m http.server 8080',
		'и откройте http://localhost:8080/',
		'',
		'Управление: WASD — движение, ЛКМ — стрельба,',
		'E — подобрать/взаимодействовать, Tab — инвентарь,',
		'Shift — рывок, 1–5/Q — чипы.',
		'',
	].join('\r\n'),
	'utf8'
);

console.log(`Готово: ${path.relative(root, appDir)}`);
console.log('Заархивируйте папку js-rogue-like и приложите zip к релизу.');
