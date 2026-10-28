import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const frontend=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const root=path.dirname(frontend),assets=path.join(frontend,"public/mosaic");
fs.mkdirSync(assets,{recursive:true});
for(const name of ["styles.css","styles","Mosaiclogo1.png"])fs.cpSync(path.join(root,name),path.join(assets,name),{recursive:true});
// Retain the standalone scorer as an independently importable factory. It does
// not import app.js, install listeners or initialize any application state.
const standalone=path.join(frontend,"public/standalone");fs.mkdirSync(standalone,{recursive:true});
fs.copyFileSync(path.join(root,"client/puzzle/scoring.js"),path.join(standalone,"puzzle-scoring.js"));
// This directory is the old sync script's disposable, wholly generated output.
// Root sources, legacy/, standalone server/build and stored data are retained.
const oldOutput=path.join(frontend,"public/legacy");
if(fs.existsSync(oldOutput))fs.rmSync(oldOutput,{recursive:true,force:true});
console.log("Synced MOSAIC styles/logo and isolated standalone scoring; no legacy runtime generated.");
