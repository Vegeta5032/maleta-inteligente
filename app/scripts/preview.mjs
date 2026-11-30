import http from 'node:http';
import {readFile} from 'node:fs/promises';
const paths = {'/':['dist/index.html','text/html'], '/style.css':['dist/style.css','text/css'], '/app.js':['dist/app.js','text/javascript']};
http.createServer(async (req,res) => {
  const path=paths[new URL(req.url,'http://localhost').pathname];
  if (!path) {res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',path[1]);res.end(await readFile(path[0]));
}).listen(4173,'127.0.0.1',()=>console.log('Vista previa: http://127.0.0.1:4173 — usa Probar demo'));
