"""Generates client/src/content from the flyer builders (PT and EN).
Run from the repo root: python3 tools/gen_content.py <pt-build-dir> <en-build-dir>"""
import sys,os,json
def load(d):
    src=open(os.path.join(d,'build.py')).read()
    pre=src.split("html=f'''")[0];post=src[src.index('import re as _re'):src.index('html=_bm(html)')]
    g={}
    cwd=os.getcwd();os.chdir(d);exec(pre,g);exec(post,g);os.chdir(cwd)
    return g
pt=load(sys.argv[1]);en=load(sys.argv[2])
def blocks(css):
    out=[];i=0
    while i<len(css):
        j=css.find('@media',i)
        if j<0: out.append(('',css[i:]));break
        out.append(('',css[i:j]));k=css.index('{',j);q=css[j:k].strip();d=1;m=k+1
        while d: d+={'{':1,'}':-1}.get(css[m],0);m+=1
        out.append((q,css[k+1:m-1]));i=m
    return out
c=''.join(b for q,b in blocks(pt['css']) if not q or 'min-width:560px' in q)
c=c.replace('content:"Exemplo "','content:var(--ex-label,"Exemplo ")')
out='client/src/content'
open(f'{out}/flyer.css','w').write(c)
open(f'{out}/dice.svg.html','w').write(pt['sym'].replace(' style="position:absolute"', ' class="sprite"'))  # no inline styles: the CSP forbids them
for lang,g in (('pt',pt),('en',en)):
    panels=[g['_bm'](g[k]) for k in ('make','roll','scene','foes','tips')]
    json.dump(panels,open(f'{out}/rules.{lang}.json','w'),ensure_ascii=False)
print('ok',len(c))
