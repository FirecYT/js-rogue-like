const path = require('path');
const ESLintPlugin = require('eslint-webpack-plugin');

module.exports = (env, argv) => {
	const mode = argv.mode || process.env.NODE_ENV || 'development';
	const production = mode === 'production';

	return {
		stats: {
			hash: false,
			version: false,
			timings: false,
			assets: false,
			chunks: false,
			modules: false,
			children: false,
			source: false,
			errors: true,
			errorDetails: true,
			warnings: true,
			colors: true,
		},
		mode,
		entry: './src/index.ts',
		output: {
			path: path.resolve(__dirname, 'build'),
			filename: 'index.js',
			clean: true,
		},
		resolve: {
			extensions: ['.tsx', '.ts', '.js'],
		},
		module: {
			rules: [
				{
					test: /\.tsx?$/,
					use: 'ts-loader',
					exclude: /node_modules/,
				},
			],
		},
		plugins: [
			new ESLintPlugin({
				configType: 'flat',
				context: path.resolve(__dirname),
				files: 'src/**/*.ts',
				extensions: 'ts',
			}),
		],
		// В релизе source map не нужен: он только раздувает сборку.
		devtool: production ? false : 'inline-source-map',
	};
};
