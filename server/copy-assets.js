// Copies static entry HTML and brand assets into dist/ for local serving and Vercel outputDirectory.
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });

fs.copyFileSync(path.join(root, 'web', 'index.html'), path.join(dist, 'index.html'));
fs.copyFileSync(path.join(root, 'assets', 'BananaSMP_Icon.png'), path.join(dist, 'logo.png'));
fs.copyFileSync(path.join(root, 'assets', 'BananaSMP_Banner.png'), path.join(dist, 'banner.png'));
