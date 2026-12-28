// Turns the built app shell into real HTML for each public page. Runs after both Vite builds.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import path from 'node:path'

const dist = path.resolve('dist')
// Node 20 has no WebSocket and the Supabase client refuses to load without one. Nothing connects at build time.
globalThis.WebSocket ??= class {}
const { render, PRERENDER_PATHS } = await import(path.resolve('dist-ssr/entry.js'))
const shell = await readFile(path.join(dist, 'index.html'), 'utf8')
const vercel = JSON.parse(await readFile('vercel.json', 'utf8'))

// The plain shell serves every other route.
await writeFile(path.join(dist, 'app.html'), shell)

// Runs before first paint. A signed-out English visitor sees the page at once; anyone whose view would differ
// (signed in, another language, returning from an email link) keeps the splash until the app has rendered.
const gate = `<script>(function(){var needsApp=false;try{
var stores=[localStorage,sessionStorage];for(var s=0;s<stores.length;s++){for(var i=0;i<stores[s].length;i++){var k=stores[s].key(i);
if(/^sb-.*-auth-token/.test(k))needsApp=true;
if(k==='profile:dev-account-state'&&JSON.parse(stores[s].getItem(k)).account)needsApp=true}}
var lang=localStorage.getItem('LANGUAGE_KEY');if(lang&&lang!=='en')needsApp=true;
if(/access_token=|type=recovery|[?&]code=/.test(location.hash+location.search))needsApp=true;
var m=localStorage.getItem('profile:colour-mode');if(m==='dark'||(m!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark'}
}catch(e){needsApp=true}
if(!needsApp){var b=document.getElementById('boot-splash');if(b)b.remove()}else{document.getElementById('root').innerHTML=''}})()</script>`

const languageSource = await readFile('src/app/LanguageContext.tsx', 'utf8')
const languageKey = languageSource.match(/STORAGE_KEY = '([^']+)'/)?.[1]
if (!languageKey) throw new Error('Could not find the language storage key in LanguageContext.tsx')

for (const route of PRERENDER_PATHS) {
  if (route !== '/' && !vercel.rewrites.some((r) => r.source === route && r.destination === `${route}/index.html`)) {
    throw new Error(`vercel.json is missing the rewrite for ${route}`)
  }
  const { html, title } = await render(route)
  if (!/<h1[\s>]/.test(html)) throw new Error(`${route} rendered without a main heading`)
  const url = `https://www.myprofile.com${route}`
  let page = shell
    .replace(/<title>.*?<\/title>/, () => `<title>${title}</title>\n    <link rel="canonical" href="${url}" />\n    <meta property="og:url" content="${url}" />\n    <noscript><style>#boot-splash{display:none!important}</style></noscript>`)
    .replace(/<meta property="og:title" content="[^"]*" \/>/, () => `<meta property="og:title" content="${title}" />`)
    .replace('<div id="root"></div>', () => `<div id="root">${html}</div>\n    ${gate.replace('LANGUAGE_KEY', languageKey)}`)
  if (!page.includes(html)) throw new Error('The #root element was not found in index.html')
  const dir = path.join(dist, route)
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, 'index.html'), page)
}

await rm('dist-ssr', { recursive: true, force: true })
console.log(`Pre-rendered ${PRERENDER_PATHS.length} public pages`)
process.exit(0) // the Supabase client can keep timers open
