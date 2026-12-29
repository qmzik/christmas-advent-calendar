import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const work = await mkdtemp(path.join(root, ".pages-build-"));
const base = "/christmas-advent-calendar";
try {
  // Stage only browser routes and their dependencies. Never export runtime data.
  await cp("app", path.join(work, "app"), {recursive:true, filter: source => source !== "app/api"});
  await mkdir(path.join(work,"lib"));
  for (const file of ["streets.js","prepare-photo.js"]) await cp("lib/"+file,path.join(work,"lib",file));
  await cp("package.json",path.join(work,"package.json"));
  await mkdir(path.join(work,"public"));
  await cp("public/village.webp",path.join(work,"public/village.webp"));
  await symlink(path.join(root,"node_modules"),path.join(work,"node_modules"),"dir");
  const css = path.join(work,"app/style.css");
  await writeFile(css,(await readFile(css,"utf8")).replaceAll('url("/village.webp")', 'url("'+base+'/village.webp")'));
  await writeFile(path.join(work,"next.config.mjs"),'export default '+JSON.stringify({output:"export",trailingSlash:true,basePath:base,turbopack:{root},env:{NEXT_PUBLIC_CALENDAR_BASE:base,NEXT_PUBLIC_CALENDAR_API:"https://christmas-advent-calendar-phi.vercel.app"}}));
  execFileSync(process.execPath,[path.join(root,"node_modules/next/dist/bin/next"),"build"],{cwd:work,stdio:"inherit"});
  await rm("dist-pages",{recursive:true,force:true});
  await cp(path.join(work,"out"),"dist-pages",{recursive:true});
  await writeFile("dist-pages/.nojekyll","");
} finally { await rm(work,{recursive:true,force:true}); }
