import './build.js'
import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import http from 'node:http'
const {default:worker}=await import('./dist/server/index.js')
export const db=new DatabaseSync(':memory:')
for(const file of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('drizzle/'+file,'utf8'))
const DB={prepare:s=>({bind:(...p)=>{const q=db.prepare(s);return {run:()=>({meta:q.run(...p)}),first:()=>q.get(...p),all:()=>({results:q.all(...p)})}}}),batch:arr=>arr.map(q=>q.run())}
export const handle=req=>worker.fetch(req,{DB})
if(process.argv[1].endsWith('dev.js'))http.createServer(async(req,res)=>{
let body=''
for await(const b of req)body+=b
const r=await handle(new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,body:body||undefined}))
res.writeHead(r.status,Object.fromEntries(r.headers))
res.end(Buffer.from(await r.arrayBuffer()))
}).listen(process.env.PORT||4173,'127.0.0.1')
