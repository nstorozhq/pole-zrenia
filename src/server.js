const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
export default {
  async fetch(req,env) {
    const {pathname}=new URL(req.url);
    if (pathname==='/' && req.method==='GET') return new Response(PAGE,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-cache','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex'}});
    if (pathname==='/robots.txt') return new Response('User-agent: *\nDisallow: /');
    if (!pathname.startsWith('/api/')) return json(null,404);
    const token=(req.headers.get('Authorization')||'').replace(/^Bearer /,'');
    if(!/^[a-f0-9]{48,64}$/.test(token))return json(null,403);
    const key=await digest(token);
    const bucket=env.BUCKET;
    if(pathname==='/api/results' && req.method==='GET' && key===KEYS.admin) {
      const objects=await bucket.list({prefix:'v1/'});
      const rows=await Promise.all(objects.objects.map(async info=>(await bucket.get(info.key)).json()));
      return json(rows);
    }
    const seat=KEYS.seats.indexOf(key)+1;
    if(!seat)return json(null,403);
    if(pathname==='/api/session' && req.method==='GET') {
      const read=async test=>{const obj=await bucket.get('v1/'+seat+'/'+test+'.json');return obj?(await obj.json()).value:undefined;};
      const [photo,memoryRange]=await Promise.all([read('photo'),read('memoryRange')]); return json({seat,photo,memoryRange});
    }
    if(pathname==='/api/answer' && req.method==='POST') {
      const raw=await req.text(); if(raw.length>256)return json(null,400);
      let body;try{body=JSON.parse(raw);}catch{return json(null,400);}
      if(!body||!validResponse(body.test,body.value))return json(null,400);
      const row={seat,test:body.test,value:body.value},path='v1/'+seat+'/'+body.test+'.json';
      const stored=await bucket.put(path,JSON.stringify(row),{onlyIf:{etagDoesNotMatch:'*'}});
      return json(stored?row:await (await bucket.get(path)).json());
    }
    return json(null,404);
  }
};
