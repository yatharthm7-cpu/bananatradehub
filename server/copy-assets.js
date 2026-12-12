// Copies static entry HTML and brand assets into dist/ and mirrors to website/dist/
// so both new (dist/) and legacy (website/dist/) Vercel outputDirectory settings work.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

async function main() {
  const root = path.join(__dirname, '..');
  const dist = path.join(root, 'dist');
  const legacyDist = path.join(root, 'website', 'dist');
  fs.mkdirSync(dist, { recursive: true });
  fs.mkdirSync(legacyDist, { recursive: true });

  fs.copyFileSync(path.join(root, 'web', 'index.html'), path.join(dist, 'index.html'));
  fs.copyFileSync(path.join(root, 'assets', 'BananaSMP_Icon.png'), path.join(dist, 'logo.png'));
  fs.copyFileSync(path.join(root, 'assets', 'BananaSMP_Banner.png'), path.join(dist, 'banner.png'));

  // Tightly trimmed transparent banner for the centered webstore hero stage.
  await sharp(path.join(root, 'assets', 'BananaSMP_Banner.png'))
    .trim()
    .png()
    .toFile(path.join(dist, 'banner-hero.png'));

  for (const name of fs.readdirSync(dist)) {
    const src = path.join(dist, name);
    if (fs.statSync(src).isFile()) {
      fs.copyFileSync(src, path.join(legacyDist, name));
    }
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
