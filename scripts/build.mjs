import {cp,mkdir,rm,readFile,writeFile} from 'node:fs/promises';

// GitHub repository administration may be separate from source-write access.
// Build correct canonical URLs before and after a repository rename.
const repository=process.env.GITHUB_REPOSITORY||'erigrus/semantio';
if(!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repository))throw new Error('Invalid GITHUB_REPOSITORY');
const [owner,name]=repository.split('/');
const rootSite=name.toLowerCase()===`${owner.toLowerCase()}.github.io`;
const siteUrl=`https://${owner.toLowerCase()}.github.io/${rootSite?'':name+'/'}`;
const repositoryUrl=`https://github.com/${repository}`;
await rm('dist',{recursive:true,force:true});await mkdir('dist');
const build = Date.now();
const modules = ['app.js','daily-puzzles.js','christmas.js','storage.js','word-graph.js',
  'graph-physics.js','engine.js','semantic-matching.js','updates.js'];
for (const file of ['style.css','favicon.svg','data']) await cp(file, `dist/${file}`, {recursive:true});
for (const file of ['index.html', ...modules]) {
  // Stamp local module URLs (including transitive imports) and the stylesheet.
  // Leave the large, checksum-versioned model downloads cached across releases.
  const content = (await readFile(file, 'utf8'))
    .replaceAll('__SEMANTIO_SITE_URL__', siteUrl)
    .replaceAll('__SEMANTIO_REPOSITORY_URL__', repositoryUrl)
    .replace(/(['"])(\.\/[\w./-]+\.(?:js|css))(?:\?v=\d+)?\1/g, `$1$2?build=${build}$1`);
  await writeFile(`dist/${file}`, content);
}
await writeFile('dist/version.json', JSON.stringify({build}));
console.log(`Semantio built in dist/ for ${siteUrl}`);
